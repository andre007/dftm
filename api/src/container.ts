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
import type { AppConfig } from './config';
import { createDb, type Db } from './db/knex';
import type { TaskRepo } from './domain/task';
import { createDbProbe, type ReadinessProbe } from './http/health';
import { KnexTaskRepo } from './infrastucture/TaskRepo';

declare module '@fastify/awilix' {
  interface Cradle {
    config: AppConfig;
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

export const createAppContainer = (config: AppConfig): AppContainer => {
  const container: AppContainer = createContainer({ injectionMode: 'PROXY', strict: true });
  const registrations: Registrations = {
    config: asValue(config),
    db: asFunction(({ config }: Cradle) => createDb(config.db))
      .singleton()
      .disposer((db) => db.destroy()),
    taskRepository: asClass(KnexTaskRepo).singleton(),
    createTask: asClass(CreateTask).singleton(),
    getTasks: asClass(GetTasks).singleton(),
    dbProbe: asFunction(createDbProbe).singleton(),
  };
  container.register(registrations);
  return container;
};
