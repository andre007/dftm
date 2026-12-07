import type { Knex } from 'knex';
import * as m0001 from './0001_create_tasks';
const migrations: Record<string, Knex.Migration> = {
  '0001_create_tasks': m0001,
};

export const migrationSource: Knex.MigrationSource<string> = {
  getMigrations: () => Promise.resolve(Object.keys(migrations).sort()),
  getMigrationName: (name) => name,
  getMigration: (name) => {
    const migration = migrations[name];
    if (!migration) throw new Error(`Unknown migration: ${name}`);
    return Promise.resolve(migration);
  },
};
