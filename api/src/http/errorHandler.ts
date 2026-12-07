import { STATUS_CODES } from 'node:http';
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

const body = (statusCode: number, message: string) => ({
  statusCode,
  error: STATUS_CODES[statusCode] ?? 'Error',
  message,
});

export const errorHandler = (
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply => {
  if (error.validation) {
    return reply.status(400).send(body(400, error.message));
  }
  if (error instanceof InvalidCursorError || error instanceof TaskValidationError) {
    return reply.status(400).send(body(400, error.message));
  }
  const pgMessage = PG_CLIENT_ERRORS[pgCode(error) ?? ''];
  if (pgMessage) {
    return reply.status(400).send(body(400, pgMessage));
  }
  if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
    return reply.status(error.statusCode).send(body(error.statusCode, error.message));
  }

  request.log.error({ err: error }, 'unhandled error');
  return reply.status(500).send(body(500, 'Internal Server Error'));
};
