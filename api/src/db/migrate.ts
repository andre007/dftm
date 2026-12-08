/**
 * Production migration runner: `node dist/migrate.js`, run by the Release workflow as a
 * one-off task with the release's own image, before the new code is deployed.
 *
 * It is knex's `migrate:latest`, without the CLI (the image has no node_modules). The
 * migrations are compiled next to this file, into dist/migrations/*.mjs, and found the
 * same way the CLI finds them in development. Only `latest`: migrations go forward in
 * production, never down (see docs/ci-cd.md).
 */
import { fileURLToPath } from 'node:url';
import { envSource, loadConfig } from '../config';
import { createDb, migrationsConfig } from './knex';

const run = async (): Promise<void> => {
  const config = await loadConfig([envSource()]);
  const db = createDb(config.db);
  try {
    const [batch, applied] = (await db.migrate.latest(
      migrationsConfig(fileURLToPath(new URL('./migrations', import.meta.url)), 'mjs'),
    )) as [number, string[]];
    console.log(applied.length ? `Batch ${batch}: ${applied.join(', ')}` : 'Already up to date');
  } finally {
    await db.destroy();
  }
};

run().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
