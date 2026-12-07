import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { CreateTaskBody, ErrorSchema, TaskSchema } from '@dftm/shared';

export const createTaskRoute: FastifyPluginAsyncTypebox = (app) => {
  app.post(
    '/tasks',
    {
      schema: {
        body: CreateTaskBody,
        response: { 201: TaskSchema, 400: ErrorSchema, 500: ErrorSchema },
      },
    },
    async (request, reply) => {
      const task = await app.diContainer.resolve('createTask').execute(request.body);
      return reply.status(201).send(task);
    },
  );
  return Promise.resolve();
};
