import { STATUS_CODES } from 'node:http';
import type { ApiError } from '@dftm/shared';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { InvalidCursorError, TaskValidationError } from '../domain/task';

// Postgres errors that mean "the client sent bad data", not "the server broke".
const PG_CLIENT_ERRORS: Record<string, string> = {
  '23514': 'Request violates a data constraint',
  '22001': 'Value too long',
};

const pgCode = (error: unknown): string | undefined => {
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
};

export const errorBody = (
  request: FastifyRequest,
  statusCode: number,
  message: string,
): ApiError => ({
  statusCode,
  error: STATUS_CODES[statusCode] ?? 'Error',
  message,
  ref: request.id,
});

const clientError = (
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: number,
  message: string,
  kind: string,
  code?: string,
): FastifyReply => {
  // Our messages name the field and rule, never the submitted value, so they are safe to log.
  request.log.warn(
    { 'error.kind': kind, 'error.message': message, ...(code && { 'error.code': code }) },
    'request rejected',
  );
  return reply.status(statusCode).send(errorBody(request, statusCode, message));
};

/**
 * Client errors keep a useful message; anything else gets a generic 500 so internals
 * (SQL, table names, stack traces) never reach the client. The full error goes into the
 * log instead.
 */
export const errorHandler = (
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply => {
  if (error.validation) {
    return clientError(request, reply, 400, error.message, 'validation');
  }
  if (error instanceof TaskValidationError) {
    return clientError(request, reply, 400, error.message, 'domain_validation');
  }
  if (error instanceof InvalidCursorError) {
    return clientError(request, reply, 400, error.message, 'invalid_cursor');
  }
  const pgMessage = PG_CLIENT_ERRORS[pgCode(error) ?? ''];
  if (pgMessage) {
    return clientError(request, reply, 400, pgMessage, 'db_constraint', pgCode(error));
  }
  if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
    return clientError(request, reply, error.statusCode, error.message, 'http', error.code);
  }

  request.log.error({ err: error }, 'request failed');
  return reply.status(500).send(errorBody(request, 500, 'Internal Server Error'));
};

/** Generic 404: doesn't echo the method or path back. */
export const notFoundHandler = (request: FastifyRequest, reply: FastifyReply): FastifyReply =>
  reply.status(404).send(errorBody(request, 404, 'Not Found'));
