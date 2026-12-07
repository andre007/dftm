import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { LivenessSchema, ReadinessSchema } from '@dftm/shared';

const uptime = () => Math.floor(process.uptime());

/**
 * Mounted by every deployable.
 * - GET /live: the process is up and the event loop answers. No dependencies, so a DB
 *   outage never makes the orchestrator restart healthy containers. For container health checks.
 * - GET /health: readiness. Also probes the DB; 503 tells the load balancer to stop routing here.
 */
export const healthRoutes: FastifyPluginAsyncTypebox = (app) => {
  app.get('/live', { schema: { response: { 200: LivenessSchema } } }, () => ({
    status: 'ok' as const,
    uptime: uptime(),
  }));

  app.get(
    '/health',
    { schema: { response: { 200: ReadinessSchema, 503: ReadinessSchema } } },
    async (request, reply) => {
      try {
        await request.diScope.resolve('dbProbe')();
        return { status: 'ok' as const, uptime: uptime(), checks: { db: 'ok' as const } };
      } catch (err) {
        // The cause goes to the log only; the response just says "down".
        request.log.error({ err, 'health.check': 'db' }, 'readiness check failed');
        return reply
          .status(503)
          .send({ status: 'error' as const, uptime: uptime(), checks: { db: 'down' as const } });
      }
    },
  );
  return Promise.resolve();
};
