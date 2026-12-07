import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { ErrorSchema, ListTasksQuery, NEXT_TOKEN_HEADER, TaskListSchema } from '@dftm/shared';

export const getTasksRoute: FastifyPluginAsyncTypebox = (app) => {
  app.get(
    '/tasks',
    {
      schema: {
        querystring: ListTasksQuery,
        response: { 200: TaskListSchema, 400: ErrorSchema, 500: ErrorSchema },
      },
    },
    async (request, reply) => {
      const { limit, nextToken } = request.query;
      const page = await request.diScope.resolve('getTasks').execute(limit, nextToken);
      if (page.nextToken) {
        void reply.header(NEXT_TOKEN_HEADER, page.nextToken);
      }
      return page.data;
    },
  );
  return Promise.resolve();
};
