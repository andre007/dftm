/**
 * Migration CLI: `migrate.ts up | down | status`.
 * Shares config loading with the server, so it works the same locally and in a deploy job.
 */
import { envSource, loadConfig } from '../config';
import { createDb } from './knex';

const command = process.argv[2];

const run = async (): Promise<void> => {
  const config = await loadConfig([envSource()]);
  const db = createDb(config.db);
  try {
    switch (command) {
      case 'up': {
        const [batch, applied] = (await db.migrate.latest()) as [number, string[]];
        console.log(
          applied.length ? `Batch ${batch}: ${applied.join(', ')}` : 'Already up to date',
        );
        break;
      }
      case 'down': {
        const [batch, reverted] = (await db.migrate.rollback()) as [number, string[]];
        console.log(
          reverted.length
            ? `Rolled back batch ${batch}: ${reverted.join(', ')}`
            : 'Nothing to roll back',
        );
        break;
      }
      case 'status': {
        const [done, pending] = (await db.migrate.list()) as [{ name: string }[], string[]];
        console.log(`Applied: ${done.map((m) => m.name).join(', ') || '-'}`);
        console.log(`Pending: ${pending.join(', ') || '-'}`);
        break;
      }
      default:
        throw new Error(`Usage: migrate <up|down|status>, got "${command ?? ''}"`);
    }
  } finally {
    await db.destroy();
  }
};

run().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
