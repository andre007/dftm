import type { Db } from '../db/knex';

export type ReadinessProbe = () => Promise<void>;

export const DB_PROBE_TIMEOUT_MS = 1_000;

export const createDbProbe =
  ({ db }: { db: Db }): ReadinessProbe =>
  async () => {
    await db.raw('select 1').timeout(DB_PROBE_TIMEOUT_MS, { cancel: true });
  };
