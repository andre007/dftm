import { buildApp } from '../app';
import { envSource, loadConfig } from '../config';
import { allRoutes } from '../routes';

const main = async (): Promise<void> => {
  const config = await loadConfig([envSource()]);
  const app = await buildApp({ config, routes: allRoutes });

  const shutdown = (signal: NodeJS.Signals): void => {
    app.log.info({ signal }, 'shutting down');
    app.close().then(
      () => process.exit(0),
      (err: unknown) => {
        app.log.error(err, 'error during shutdown');
        process.exit(1);
      },
    );
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  await app.listen({ host: config.server.host, port: config.server.port });
};

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
