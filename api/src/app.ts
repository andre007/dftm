import { fastifyAwilixPlugin } from '@fastify/awilix';
import { NEXT_TOKEN_HEADER } from '@dftm/shared';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { TypeBoxValidatorCompiler, type TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import Fastify, { type FastifyInstance, type FastifyPluginAsync } from 'fastify';
import type { AppConfig } from './config';
import { createAppContainer, type AppContainer } from './container';
import { errorHandler } from './http/errorHandler';

import { healthRoutes } from './routes/health';

export interface BuildAppOptions {
  config: AppConfig;
  routes: FastifyPluginAsync[];
  container?: AppContainer;
}

export const buildApp = async ({
  config,
  routes,
  container = createAppContainer(config),
}: BuildAppOptions): Promise<FastifyInstance> => {
  const app = Fastify({
    logger: {
      level: config.logLevel,
      ...(config.env === 'development' && { transport: { target: 'pino-pretty' } }),
    },
    bodyLimit: 16 * 1024,
    requestTimeout: 15_000,
    connectionTimeout: 75_000,
  }).withTypeProvider<TypeBoxTypeProvider>();

  app.setValidatorCompiler(TypeBoxValidatorCompiler);

  app.setErrorHandler(errorHandler);
  await app.register(helmet);
  if (config.cors.origins.length > 0) {
    // Only needed if the UI is served from another origin. Browsers hide custom response
    // headers cross-origin unless they are listed in Access-Control-Expose-Headers.
    await app.register(cors, {
      origin: config.cors.origins,
      exposedHeaders: [NEXT_TOKEN_HEADER],
    });
  }
  await app.register(fastifyAwilixPlugin, {
    container,
    disposeOnClose: true,
    disposeOnResponse: false,
    strictBooleanEnforced: true,
  });

  await app.register(healthRoutes);
  for (const route of routes) {
    await app.register(route);
  }

  return app;
};
