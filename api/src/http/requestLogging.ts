import { createHmac } from 'node:crypto';
import { fingerprintBody, REQUEST_ID_HEADER } from '@dftm/shared';
import { asValue } from 'awilix';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AppConfig } from '../config';

const MAX_LOGGED_PATH = 200;

const pathOf = (url: string): string => {
  // The query string is never logged: it carries nextToken.
  const path = url.split('?', 1)[0] ?? '';
  return path.length > MAX_LOGGED_PATH ? `${path.slice(0, MAX_LOGGED_PATH)}…` : path;
};

const expectedBodyFields = (request: FastifyRequest): string[] => {
  const schema = request.routeOptions.schema?.body as { properties?: object } | undefined;
  return schema?.properties ? Object.keys(schema.properties) : [];
};

/** Only for failed requests: describing the body costs CPU, and successes don't need it. */
const bodyLogFields = (request: FastifyRequest, hmacKey: string | undefined) => {
  if (request.body === undefined) return {};
  return {
    'http.request.body': fingerprintBody(request.body, expectedBodyFields(request)),
    'http.request.body.size': Number(request.headers['content-length'] ?? 0),
    // Keyed hash of the parsed body: the same payload gives the same value, so repeats can
    // be grouped or matched to a user's retry, but it can't be reversed or brute-forced
    // without the key.
    ...(hmacKey && {
      'http.request.body.hmac': createHmac('sha256', hmacKey)
        .update(JSON.stringify(request.body))
        .digest('hex')
        .slice(0, 32),
    }),
  };
};

const levelFor = (status: number) => (status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info');

export const registerRequestLogging = (app: FastifyInstance, config: AppConfig): void => {
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    void reply.header(REQUEST_ID_HEADER, request.id);
    request.diScope.register({ logger: asValue(request.log) });
  });

  app.addHook('onResponse', async (request: FastifyRequest, reply: FastifyReply) => {
    const status = reply.statusCode;
    request.log[levelFor(status)](
      {
        'http.request.method': request.method,
        'http.route': request.routeOptions.url ?? null,
        'url.path': pathOf(request.url),
        'http.response.status_code': status,
        duration_ms: Math.round(reply.elapsedTime * 100) / 100,
        ...(status >= 400 && bodyLogFields(request, config.logging.bodyHmacKey)),
      },
      'request completed',
    );
  });
};
