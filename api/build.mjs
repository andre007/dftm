// Bundles each entrypoint into a single tree-shaken ESM file under dist/.
// Only the production image runs these; dev uses tsx directly on the sources.
import { build } from 'esbuild';

await build({
  entryPoints: {
    server: 'src/entrypoints/server.ts',
    migrate: 'src/db/migrate.ts',
  },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  minify: false,
  treeShaking: true,
  // Some bundled CJS deps call require(); give the ESM output a real one.
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  // knex lazily requires every dialect driver; only pg is installed and used.
  external: [
    'pino-pretty',
    'pg-native',
    'pg-query-stream',
    'better-sqlite3',
    'sqlite3',
    'mysql',
    'mysql2',
    'mariadb',
    'mariadb/callback',
    'oracledb',
    'tedious',
  ],
  logLevel: 'info',
});

// Migrations stay separate files, as knex expects: dist/migrate.js finds them in
// dist/migrations, like the knex CLI finds the .ts sources in development. Each one only
// imports knex's types, so there is nothing to bundle. `.mjs` so Node and knex load them as
// ES modules whatever the surrounding package.json says.
await build({
  entryPoints: ['src/db/migrations/*.ts'],
  outdir: 'dist/migrations',
  outExtension: { '.js': '.mjs' },
  bundle: false,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  logLevel: 'info',
});
