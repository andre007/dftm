import { diContainer } from '@fastify/awilix';
import { asFunction, asValue } from 'awilix';
import type { AppConfig } from './config';
import { createDb, type Db } from './db/knex';

/**
 * Typed cradle: everything resolvable from the container.
 * Route modules add their own services/repositories here as they are built.
 */
declare module '@fastify/awilix' {
  interface Cradle {
    config: AppConfig;
    db: Db;
  }
}

export const registerDependencies = (config: AppConfig): void => {
  diContainer.register({
    config: asValue(config),
    db: asFunction(({ config }: { config: AppConfig }) => createDb(config.db))
      .singleton()
      .disposer((db) => db.destroy()),
  });
};
