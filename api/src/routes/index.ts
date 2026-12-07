import type { FastifyPluginAsync } from 'fastify';
import { createTaskRoute } from './tasks/createTask';
import { getTasksRoute } from './tasks/getTasks';

export const queryRoutes: FastifyPluginAsync[] = [getTasksRoute];
export const commandRoutes: FastifyPluginAsync[] = [createTaskRoute];

export const allRoutes: FastifyPluginAsync[] = [...queryRoutes, ...commandRoutes];
