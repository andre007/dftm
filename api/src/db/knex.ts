import knex, { type Knex } from 'knex';
import type { AppConfig } from '../config';
import { migrationSource } from './migrations';

export type Db = Knex;

export const createDb = (config: AppConfig['db']): Db =>
  knex({
    client: 'pg',
    connection: {
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.database,
      ssl: config.ssl ? { rejectUnauthorized: true } : false,
    },
    pool: { min: config.pool.min, max: config.pool.max },
    migrations: { migrationSource, tableName: 'knex_migrations' },
  });
