export type ConfigSource = () => Promise<Record<string, unknown>>;

type Env = Record<string, string | undefined>;

export const envSource =
  (env: Env = process.env): ConfigSource =>
  () =>
    Promise.resolve({
      env: env.NODE_ENV,
      logLevel: env.LOG_LEVEL,
      service: { name: env.SERVICE_NAME, version: env.SERVICE_VERSION },
      logging: { bodyHmacKey: env.LOG_BODY_HMAC_KEY },
      server: { host: env.HOST, port: env.PORT },
      cors: {
        origins: env.CORS_ORIGINS?.split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      },
      db: {
        host: env.DB_HOST,
        port: env.DB_PORT,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        database: env.DB_NAME,
        ssl: env.DB_SSL,
        pool: { min: env.DB_POOL_MIN, max: env.DB_POOL_MAX },
      },
    });
