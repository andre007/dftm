import { fastifyAwilixPlugin } from '@fastify/awilix';
import { NEXT_TOKEN_HEADER } from '@dftm/shared';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { TypeBoxValidatorCompiler, type TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import Fastify, { LogController, type FastifyInstance, type FastifyPluginAsync } from 'fastify';
import type { AppConfig } from './config';
import { createAppContainer, override, type Registrations } from './container';
import { errorHandler, notFoundHandler } from './http/errorHandler';
import { genReqId, loggerOptions } from './http/logger';
import { registerRequestLogging } from './http/requestLogging';
import { healthRoutes } from './routes/health';

export interface BuildAppOptions {
  config: AppConfig;
  routes: FastifyPluginAsync[];
  /** Replaces production registrations (e.g. fakes in tests), checked against Cradle. */
  overrides?: Partial<Registrations>;
  logStream?: NonNullable<Parameters<typeof loggerOptions>[1]>;
}

export const buildApp = async ({
  config,
  routes,
  overrides,
  logStream,
}: BuildAppOptions): Promise<FastifyInstance> => {
  const app = Fastify({
    logger: loggerOptions(config, logStream),
    genReqId,
    logController: new LogController({
      requestIdLogLabel: 'req_id',
      disableRequestLogging: true,
    }),
    bodyLimit: 16 * 1024,
    requestTimeout: 15_000,
    connectionTimeout: 75_000,
  }).withTypeProvider<TypeBoxTypeProvider>();

  app.setValidatorCompiler(TypeBoxValidatorCompiler);

  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);
  await app.register(helmet);
  if (config.cors.origins.length > 0) {
    // Only needed if the UI is served from another origin. Browsers hide custom response
    // headers cross-origin unless they are listed in Access-Control-Expose-Headers.
    await app.register(cors, {
      origin: config.cors.origins,
      exposedHeaders: [NEXT_TOKEN_HEADER],
    });
  }
  const container = createAppContainer(config, app.log);
  if (overrides) override(container, overrides);
  await app.register(fastifyAwilixPlugin, {
    container,
    disposeOnClose: true,
    disposeOnResponse: false,
    strictBooleanEnforced: true,
  });
  // After awilix: needs request.diScope.
  registerRequestLogging(app, config);

  await app.register(healthRoutes);
  for (const route of routes) {
    await app.register(route);
  }

  return app;
};
