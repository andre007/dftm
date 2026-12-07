import type { FastifyPluginAsync } from 'fastify';


export const queryRoutes: FastifyPluginAsync[] = [];
export const commandRoutes: FastifyPluginAsync[] = [];

export const allRoutes: FastifyPluginAsync[] = [...queryRoutes, ...commandRoutes];
