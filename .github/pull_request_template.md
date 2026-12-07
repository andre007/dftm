## What and why

<!-- One or two sentences. Link the issue if there is one. -->

## How it was tested

<!-- Tests added or changed; anything checked by hand. -->

## Checklist

- [ ] Tests cover the change, and `npm test` passes locally
- [ ] No secrets, task content or other user data in logs, errors or fixtures
- [ ] **Migrations** (skip if none): the migration is backward-compatible. The release
      currently in production keeps working on the new schema, so it can be rolled back
      without touching the database. See [docs/ci-cd.md](../docs/ci-cd.md#migrations).
