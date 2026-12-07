import { describe, expect, it } from '@jest/globals';
import { envSource, loadConfig, type ConfigSource } from '.';

const minimalEnv = { DB_HOST: 'db', DB_USER: 'u', DB_PASSWORD: 'p', DB_NAME: 'n' };
const source =
  (value: Record<string, unknown>): ConfigSource =>
  () =>
    Promise.resolve(value);

describe('loadConfig', () => {
  it('applies defaults and converts env strings to typed values', async () => {
    const config = await loadConfig([
      envSource({ ...minimalEnv, PORT: '8080', DB_SSL: 'true', DB_POOL_MAX: '3' }),
    ]);

    expect(config).toEqual({
      env: 'development',
      logLevel: 'info',
      server: { host: '0.0.0.0', port: 8080 },
      service: { name: 'tasks-api', version: 'dev' },
      logging: {},
      cors: { origins: [] },
      db: {
        host: 'db',
        port: 5432,
        user: 'u',
        password: 'p',
        database: 'n',
        ssl: true,
        pool: { min: 0, max: 3 },
      },
    });
  });

  it('parses CORS_ORIGINS as a comma-separated list, ignoring blanks', async () => {
    const config = await loadConfig([
      envSource({ ...minimalEnv, CORS_ORIGINS: ' https://a.example.com, ,http://localhost:5173 ' }),
    ]);

    expect(config.cors.origins).toEqual(['https://a.example.com', 'http://localhost:5173']);
  });

  it('lets later sources win, without undefined erasing earlier values', async () => {
    const config = await loadConfig([
      envSource(minimalEnv),
      source({ db: { password: 'from-secrets', host: undefined } }),
    ]);

    expect(config.db.password).toBe('from-secrets');
    expect(config.db.host).toBe('db');
  });

  it('reports every invalid field', async () => {
    await expect(
      loadConfig([envSource({ ...minimalEnv, PORT: '70000', NODE_ENV: 'staging' })]),
    ).rejects.toThrow(/Invalid configuration:[\s\S]*\/env[\s\S]*\/server\/port/);
  });

  it('fails when required database settings are missing', async () => {
    await expect(loadConfig([envSource({})])).rejects.toThrow(/\/db\/host/);
  });
});
