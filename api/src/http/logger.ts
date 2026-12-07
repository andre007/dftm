import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { REQUEST_ID_HEADER } from '@dftm/shared';
import type { FastifyServerOptions } from 'fastify';
import type { AppConfig } from '../config';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Reuses an incoming X-Request-Id (e.g. from the UI or a gateway) only if it is a UUID,
 * so a client can't inject arbitrary text into every log line. Otherwise a new one.
 */
export const genReqId = (req: IncomingMessage): string => {
  const incoming = req.headers[REQUEST_ID_HEADER];
  return typeof incoming === 'string' && UUID.test(incoming)
    ? incoming.toLowerCase()
    : randomUUID();
};

/** Type, code, message and stack only. Never enumerable extras such as pg's `detail`, which can echo row values. */
export const serializeError = (
  err: unknown,
): { type: string; message: string; stack: string; code?: string } => {
  if (!(err instanceof Error)) return { type: typeof err, message: String(err), stack: '' };
  const code = (err as { code?: unknown }).code;
  return {
    type: err.constructor.name,
    ...(typeof code === 'string' && { code }),
    message: err.message,
    stack: err.stack ?? '',
  };
};

type LoggerOptions = Exclude<NonNullable<FastifyServerOptions['logger']>, boolean>;

/**
 * NDJSON on stdout with OpenTelemetry-style field names, so CloudWatch Logs Insights,
 * Loki or Datadog can query fields without parsing. Shipping logs is an infra concern.
 */
export const loggerOptions = (
  config: AppConfig,
  stream?: NonNullable<LoggerOptions['stream']>,
): LoggerOptions => ({
  level: config.logLevel,
  base: {
    'service.name': config.service.name,
    'service.version': config.service.version,
    'deployment.environment': config.env,
  },
  timestamp: () => `,"time":"${new Date().toISOString()}"`,
  formatters: { level: (label) => ({ level: label }) },
  serializers: { err: serializeError },
  // Defence in depth: nothing logs headers today, but if someone adds req logging later
  // credentials still never reach the log stream.
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'headers.authorization',
      'headers.cookie',
    ],
    censor: '[redacted]',
  },
  ...(stream
    ? { stream }
    : config.env === 'development' && {
        transport: {
          target: 'pino-pretty',
          // Constant per process; hidden locally to keep the dev console readable.
          options: { ignore: 'service.name,service.version,deployment.environment' },
        },
      }),
});
