import type { AppConfig } from '../config';
import type { TaskRow } from '../db/tables';

export const testConfig: AppConfig = {
  env: 'test',
  logLevel: 'silent',
  service: { name: 'tasks-api', version: 'test' },
  logging: {},
  server: { host: '127.0.0.1', port: 0 },
  cors: { origins: [] },
  db: {
    host: 'localhost',
    port: 5432,
    user: 'test',
    password: 'test',
    database: 'test',
    ssl: false,
    pool: { min: 0, max: 1 },
  },
};

let seq = 0;
/** Rows newest first, 1 second apart, ids are valid uuids. */
export const makeRow = (overrides: Partial<TaskRow> = {}): TaskRow => {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    title: `task ${seq}`,
    description: null,
    created_at: new Date(Date.UTC(2026, 11, 7, 12, 0, 60 - seq)),
    ...overrides,
  };
};
