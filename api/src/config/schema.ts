import Type, { type Static } from 'typebox';

export const ConfigSchema = Type.Object({
  env: Type.Union([Type.Literal('development'), Type.Literal('test'), Type.Literal('production')], {
    default: 'development',
  }),
  logLevel: Type.Union(
    [
      Type.Literal('fatal'),
      Type.Literal('error'),
      Type.Literal('warn'),
      Type.Literal('info'),
      Type.Literal('debug'),
      Type.Literal('trace'),
      Type.Literal('silent'),
    ],
    { default: 'info' },
  ),
  service: Type.Object({
    // Distinguishes deployables in logs (e.g. tasks-queries vs tasks-commands later).
    name: Type.String({ minLength: 1, default: 'tasks-api' }),
    // Set by CI (e.g. the git SHA). Logged only; never sent to clients.
    version: Type.String({ minLength: 1, default: 'dev' }),
  }),
  logging: Type.Object({
    // Secret key for the request body HMAC in logs. Unset: no hash is logged.
    bodyHmacKey: Type.Optional(Type.String({ minLength: 16 })),
  }),
  server: Type.Object({
    host: Type.String({ default: '0.0.0.0' }),
    port: Type.Integer({ minimum: 1, maximum: 65535, default: 3000 }),
  }),
  cors: Type.Object({
    // Empty (default): CORS is off and only same-origin browsers can call the API.
    origins: Type.Array(Type.String({ minLength: 1 }), { default: [] }),
  }),
  db: Type.Object({
    host: Type.String({ minLength: 1 }),
    port: Type.Integer({ minimum: 1, maximum: 65535, default: 5432 }),
    user: Type.String({ minLength: 1 }),
    password: Type.String(),
    database: Type.String({ minLength: 1 }),
    ssl: Type.Boolean({ default: false }),
    pool: Type.Object({
      min: Type.Integer({ minimum: 0, default: 0 }),
      max: Type.Integer({ minimum: 1, default: 10 }),
    }),
  }),
});

export type AppConfig = Static<typeof ConfigSchema>;
