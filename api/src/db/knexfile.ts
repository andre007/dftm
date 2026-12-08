/**
 * Configuration for the knex CLI, used in development (`npm run db:*`). It reads the same
 * environment as the server, and runs the TypeScript migrations from source through tsx.
 * The production image doesn't use the CLI: it runs `dist/migrate.js`.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Knex } from 'knex';
import { envSource, loadConfig } from '../config';
import { knexConfig, migrationsConfig } from './knex';

// The repo's .env, like `npm run dev` (the knex CLI can't take --env-file itself).
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = await loadConfig([envSource()]);

const knexfile: Knex.Config = {
  ...knexConfig(config.db),
  migrations: migrationsConfig(fileURLToPath(new URL('./migrations', import.meta.url)), 'ts'),
};

export default knexfile;
