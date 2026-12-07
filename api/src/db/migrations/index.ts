import type { Knex } from 'knex';

/**
 * Migrations are imported statically (not discovered on disk) so the bundler can
 * include them in the build output. Add new ones here, keyed by sortable name:
 *
 *   import * as m0001 from './0001_create_tasks';
 *   const migrations = { '0001_create_tasks': m0001 };
 *
 * Each migration module exports `up(knex)` and `down(knex)`.
 */
const migrations: Record<string, Knex.Migration> = {};

export const migrationSource: Knex.MigrationSource<string> = {
  getMigrations: () => Promise.resolve(Object.keys(migrations).sort()),
  getMigrationName: (name) => name,
  getMigration: (name) => {
    const migration = migrations[name];
    if (!migration) throw new Error(`Unknown migration: ${name}`);
    return Promise.resolve(migration);
  },
};
