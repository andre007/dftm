import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { buildTestApp, type TestApp } from '../test/app';

let t: TestApp;
beforeEach(async () => {
  t = await buildTestApp();
});
afterEach(async () => {
  await t.app.close();
});

describe('GET /live', () => {
  it('is ok without touching the database', async () => {
    t.dbProbe.mockRejectedValue(new Error('db down'));

    const res = await t.app.inject({ method: 'GET', url: '/live' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', uptime: expect.any(Number) });
    expect(t.dbProbe).not.toHaveBeenCalled();
  });
});

describe('GET /health', () => {
  it('is ready when the database answers', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', uptime: expect.any(Number), checks: { db: 'ok' } });
    expect(t.dbProbe).toHaveBeenCalledTimes(1);
  });

  it('returns 503 when the database probe fails', async () => {
    t.dbProbe.mockRejectedValue(new Error('timeout'));

    const res = await t.app.inject({ method: 'GET', url: '/health' });

    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({
      status: 'error',
      uptime: expect.any(Number),
      checks: { db: 'down' },
    });
  });

  it('sends security headers', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/health' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
  });
});
