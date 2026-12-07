import { jest } from '@jest/globals';
import { asValue } from 'awilix';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import type { AppConfig } from '../config';
import { createAppContainer, override } from '../container';
import type { TaskRepo } from '../domain/task';
import type { ReadinessProbe } from '../http/health';
import { allRoutes } from '../routes';
import { testConfig } from './fixtures';

export interface TestApp {
  app: FastifyInstance;
  repo: {
    getTasks: jest.Mock<TaskRepo['getTasks']>;
    createTask: jest.Mock<TaskRepo['createTask']>;
  };
  dbProbe: jest.Mock<ReadinessProbe>;
}

/** The real app (routes, schemas, error handler, DI), with data access replaced by mocks. */
export const buildTestApp = async (config: AppConfig = testConfig): Promise<TestApp> => {
  const repo = {
    getTasks: jest.fn<TaskRepo['getTasks']>(),
    createTask: jest.fn<TaskRepo['createTask']>(),
  };
  const dbProbe = jest.fn<ReadinessProbe>().mockResolvedValue(undefined);

  const container = createAppContainer(config);
  override(container, { taskRepository: asValue(repo), dbProbe: asValue(dbProbe) });

  const app = await buildApp({ config, routes: allRoutes, container });
  await app.ready();
  return { app, repo, dbProbe };
};
