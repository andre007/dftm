import knex, { type Knex } from 'knex';
import type { AppConfig } from '../config';

export type Db = Knex;

/**
 * Migrations follow knex's own conventions: one file per migration in `migrations/`, created
 * with `npm run db:make -- <name>`, discovered from the folder, and tracked by knex in
 * `knex_migrations` (with `knex_migrations_lock` so two runners never migrate at once).
 */
export const migrationsConfig = (
  directory: string,
  extension: 'ts' | 'mjs',
): Knex.MigratorConfig => ({
  directory,
  extension,
  loadExtensions: [`.${extension}`],
  tableName: 'knex_migrations',
});

export const knexConfig = (config: AppConfig['db']): Knex.Config => ({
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
});

export const createDb = (config: AppConfig['db']): Db => knex(knexConfig(config));
