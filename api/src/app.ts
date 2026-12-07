import { fastifyAwilixPlugin } from '@fastify/awilix';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import Fastify, { type FastifyInstance, type FastifyPluginAsync } from 'fastify';
import type { AppConfig } from './config';
import { registerDependencies } from './container';

export interface BuildAppOptions {
  config: AppConfig;
  routes: FastifyPluginAsync[];
}

export const buildApp = async ({ config, routes }: BuildAppOptions): Promise<FastifyInstance> => {
  const app = Fastify({
    logger: {
      level: config.logLevel,
      ...(config.env === 'development' && { transport: { target: 'pino-pretty' } }),
    },
  }).withTypeProvider<TypeBoxTypeProvider>();

  await app.register(fastifyAwilixPlugin, {
    disposeOnClose: true,
    disposeOnResponse: false,
    strictBooleanEnforced: true,
  });
  registerDependencies(config);

  for (const route of routes) {
    await app.register(route);
  }

  return app;
};
