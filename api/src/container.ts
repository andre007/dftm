import type { Cradle } from '@fastify/awilix';
import {
  asClass,
  asFunction,
  asValue,
  createContainer,
  type AwilixContainer,
  type Resolver,
} from 'awilix';
import { CreateTask } from './application/CreateTask';
import { GetTasks } from './application/GetTasks';
import type { Logger } from './application/logger';
import type { AppConfig } from './config';
import { createDb, type Db } from './db/knex';
import type { TaskRepo } from './domain/task';
import { createDbProbe, type ReadinessProbe } from './http/health';
import { KnexTaskRepo } from './infrastucture/TaskRepo';

declare module '@fastify/awilix' {
  interface Cradle {
    config: AppConfig;
    logger: Logger;
    db: Db;
    taskRepository: TaskRepo;
    createTask: CreateTask;
    getTasks: GetTasks;
    dbProbe: ReadinessProbe;
  }
}

export type AppContainer = AwilixContainer<Cradle>;
export type Registrations = { [K in keyof Cradle]: Resolver<Cradle[K]> };

export const override = (container: AppContainer, registrations: Partial<Registrations>): void => {
  container.register(registrations);
};

/**
 * `logger` is the app logger here; each request's scope overrides it with the request's
 * logger (see registerRequestLogging), so anything resolved per request logs with req_id.
 */
export const createAppContainer = (config: AppConfig, logger: Logger): AppContainer => {
  const container: AppContainer = createContainer({ injectionMode: 'PROXY', strict: true });
  const registrations: Registrations = {
    config: asValue(config),
    logger: asValue(logger),
    db: asFunction(({ config }: Cradle) => createDb(config.db))
      .singleton()
      .disposer((db) => db.destroy()),
    taskRepository: asClass(KnexTaskRepo).singleton(),
    // Scoped: it depends on the request-scoped logger.
    createTask: asClass(CreateTask).scoped(),
    getTasks: asClass(GetTasks).singleton(),
    dbProbe: asFunction(createDbProbe).singleton(),
  };
  container.register(registrations);
  return container;
};
