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
