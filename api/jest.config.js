export default {
  testEnvironment: 'node',
  // rootDir is the repo root so the shared contract package is tested and measured here
  // too: the API is its main consumer.
  rootDir: '..',
  roots: ['<rootDir>/api/src', '<rootDir>/shared/src'],
  extensionsToTreatAsEsm: ['.ts'],
  transform: {
    '^.+\\.ts$': [
      '@swc/jest',
      {
        jsc: { parser: { syntax: 'typescript' }, target: 'es2024' },
        module: { type: 'es6' },
      },
    ],
    // `cookie` (used by fastify.inject via light-my-request) is ESM-only but is require()d
    // from CJS. Jest on Node < 24.9 can't require ESM, so compile just that package to CJS.
    'node_modules/cookie/.+\\.js$': ['@swc/jest', { module: { type: 'commonjs' } }],
  },
  transformIgnorePatterns: ['node_modules/(?!cookie/)'],
  collectCoverageFrom: [
    'api/src/**/*.ts',
    'shared/src/**/*.ts',
    '!**/*.test.ts',
    '!api/src/test/**',
    '!api/src/entrypoints/**',
    '!api/src/db/migrate.ts',
    '!api/src/db/knexfile.ts',
    '!api/src/db/migrations/**',
  ],
  coverageDirectory: '<rootDir>/api/coverage',
  coverageReporters: ['text', 'lcov'],
  coverageThreshold: {
    global: { lines: 80, statements: 80, functions: 80, branches: 80 },
  },
};
