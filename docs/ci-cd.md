# CI/CD

Three workflows in `.github/workflows`, all on GitHub Actions:

| Workflow      | Runs on                                                                             | Does                                                                           |
| ------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `ci.yml`      | push to any branch except `main`, pull requests, merge queue, and called by Release | format, lint, type check, tests with coverage, builds, CDK synth, Docker image |
| `release.yml` | push to `main` (a merged PR)                                                        | CI, then publish, migrate, deploy, smoke test, tag; auto-rollback              |
| `deploy.yml`  | by hand (any tag), and called by Release                                            | deploys an existing release: no rebuild, no migrations                         |

## CI

Two jobs run in parallel. Both are the required status checks.

- **verify**: `npm ci`, `format:check`, `lint`, `typecheck`, `npm test` (each workspace's own
  tests; the api enforces 80% coverage), the UI build, `cdk synth`. The api bundle is built
  by the image job instead.
  Coverage reports are uploaded as an artifact.
- **image**: builds `api/Dockerfile` with the GitHub Actions layer cache, starts the container,
  and checks it answers HTTP. The image size goes in the run summary.

A newer push to the same branch or PR cancels the run in progress. Runs for `main` are never
cancelled, because they belong to a release.

## Release (push to main)

```
ci ──────────────────────┐
prepare ─► publish ──────┴─► migrate ─► deploy ─┬─► tag
                                                └─► rollback (only if deploy failed)
```

1. **ci**: the same CI as above. It runs alongside publishing, to save time, but `migrate`
   waits for it. A failing check stops the release before production is touched, so a push
   with a failing test never deploys. The image and UI already uploaded for it are simply
   never used.
2. **prepare**: picks the tag `vYYYYMMDD.<run number>`, and the previous tag (the rollback
   target).
3. **publish**: pushes the image to ECR tagged with the release tag and the commit SHA, and
   uploads the UI build to `s3://<bucket>/releases/<tag>/`. Every release keeps its own UI
   copy, so a rollback copies files instead of rebuilding.
4. **migrate**: runs `migrate.js up` from the new image as a one-off ECS task, before any new
   code serves traffic (see [Migrations](#migrations)).
5. **deploy**: calls `deploy.yml` with the new tag.
6. **tag**: only when everything above succeeded. So the newest tag is always what's
   running in production.
7. **rollback**: when the deploy or its smoke test fails, it calls `deploy.yml` with the
   previous tag. The run stays red and no tag is created.

Releases are serialized (`concurrency: release`) and never cancelled half-way.

Until `DEPLOY_ENABLED` is set, a release is CI plus a tag. Those early tags have no image or
UI in AWS, so deploying one fails at the first step ("Check the release artifacts exist")
without touching anything.

### Keeping the Docker build fast

The api is built inside Docker (reproducible anywhere, toolchain pinned in the Dockerfile).
That costs a second `npm ci` and a slower build, which is kept small this way:

- **Layer cache in GitHub Actions** (`cache-from/to: type=gha`, `mode=max`, intermediate stages
  included). The `manifests` stage copies only `package.json` files and the lockfile, so the
  `npm ci` layer is reused until dependencies change. A source-only change re-runs just the
  esbuild step, which takes seconds.
- **npm cache mount** (`RUN --mount=type=cache,target=/root/.npm`). When dependencies do
  change, local rebuilds download only what's new.
- **In parallel.** In CI the image builds alongside lint and tests. In Release the image is
  built and pushed while CI runs, and the deploy waits for both.
- **One install per job.** The Docker build only installs the api workspace's dependencies,
  not the whole monorepo.

### Can a failed deploy block the merge?

Not on this repository. Blocking a merge on a deploy needs GitHub's **merge queue**, and
GitHub offers it only to organization-owned repositories (public ones, or private ones on
Enterprise Cloud). This one belongs to a personal account. So the merge gate is the PR,
and the deploy is guarded after the merge:

- **Before merge**: required checks plus "require branches to be up to date". The PR must pass
  CI on top of the current `main`, which is exactly what will be released. That is what a
  merge queue would check too, minus the deploy.
- **After merge**: if the deploy or smoke test fails, production goes back to the previous
  release automatically. The failed run says why. The fix is a new PR, or a revert PR.

`ci.yml` already listens to `merge_group`. If the repo moves to an organization, enable the
merge queue and CI runs on the queued merge commit with no workflow changes. Deploying
from the queue itself is possible but deploys code that isn't on `main` yet. Even then,
I'd keep deploys on `main`.

## Deploying any tag, and rollbacks

Actions → **Deploy** → Run workflow → tag, e.g. `v20261207.42`.

For that tag, it:

1. Checks that the image (ECR) and the UI (S3) for the tag exist.
2. Runs `cdk deploy` from the tag's commit, with `imageTag=<tag>`. CDK waits for the ECS
   service to stabilize. The deployment circuit breaker rolls the service back if new
   tasks keep failing health checks.
3. Points the site at that release's UI (copy `releases/<tag>/` to `site/`, invalidate
   `/index.html`; hashed assets never need invalidating).
4. Smoke-tests `GET /health`.

The API goes out before the UI. A new API must keep serving the previous UI; the reverse
isn't required.

Deploying the infrastructure from the tag's commit means a rollback restores the whole
release: code, task definition and settings. Stateful resources (the database, buckets) are
retained by CDK, so an older template never deletes them.

## Migrations

The question is what a rollback does with the schema. The answer is nothing: **migrations are
forward-only and backward-compatible**, and deploys never run them.

- **Forward-only.** Automation never runs `down`. Undoing a migration in production means
  writing a new migration. `down` stays useful locally (`npm run db:rollback`).
- **Backward-compatible (expand/contract).** Every migration must keep the release currently
  in production working. A breaking change is split across releases:
  1. _expand_: add the new column or table (nullable or with a default); old code ignores it;
  2. _migrate_: new code writes both, and data is backfilled;
  3. _contract_: once no release that needs the old shape can be deployed, drop it.

  Renaming a column is add + copy + drop, over three releases. The PR template asks this
  question for every migration.

- **Run before the code.** Release runs migrations, then deploys. During the rollout, old
  and new tasks both run against the new schema, which works because of the rule above.
- **Rollbacks skip them.** Running the old release's `migrate up` would fail anyway: knex
  refuses to run when the database has migrations its code doesn't know about. Since the
  schema is compatible, the old code just runs on it.
- **Same image.** The migration task uses the release's own image
  (`node dist/migrate.js up`), so migrations ship and are versioned with the code that
  needs them.
- **Long migrations** (big backfills, index builds on large tables) don't belong in a
  release step. `ecs wait` gives up after 10 minutes. Run them out of band, in batches,
  and use `CREATE INDEX CONCURRENTLY`.

## The Docker image

`api/Dockerfile` is a multi-stage build, run from the repository root:

```bash
docker build -f api/Dockerfile -t tasks-api .
```

The stages:

1. **manifests**: just the `package.json` files and the lockfile, so `npm ci` is cached until
   the dependencies change.
2. **build**: `npm ci` for the api workspace (dev dependencies included), then esbuild bundles
   `dist/server.js` and `dist/migrate.js`. Every dependency is tree-shaken into the bundle.
3. **runtime**: the same pinned Node Alpine image, with only `dist/`. There are no
   `node_modules`, no TypeScript, Jest or sources, and npm/yarn/corepack are removed too.
   It runs as the non-root `node` user, with `NODE_ENV=production`, a `HEALTHCHECK` on
   `/live`, and exec-form `CMD` (so Node gets SIGTERM and shuts down gracefully).

Measured locally:

| Image                                                | Compressed | On disk |
| ---------------------------------------------------- | ---------- | ------- |
| `build` stage (what a single-stage image would ship) | 116 MB     | 483 MB  |
| final image                                          | 64 MB      | 257 MB  |
| of which the `node:22-alpine` base                   |            | 239 MB  |

The app itself adds 15 MB: the two bundles and their source maps.

The base image is pinned by digest, and Dependabot bumps it. `SERVICE_VERSION` is baked in
from the release tag, so every log line says which release wrote it. `.dockerignore` is an
allowlist, so secrets such as `.env` never reach the build context.

## Repository settings (by hand)

**Branch protection for `main`** (Settings → Branches, or a ruleset):

- Require a pull request before merging.
- Require status checks: `verify` and `image` (they show up after the first CI run).
- Require branches to be up to date before merging.
- Block force pushes and deletions.

**Environment `production`** (Settings → Environments):

- Optionally, required reviewers (asked once per job that uses the environment: publish,
  migrate, deploy) and deployment branches and tags limited to `main` and `v*`.
- Variables, filled in from the CDK stack outputs once the infrastructure exists:

| Variable                          | Example                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------- |
| `DEPLOY_ENABLED`                  | `true`. Until it is set, Release runs CI and creates the tag, but skips the AWS steps             |
| `AWS_REGION`                      | `eu-central-1`                                                                                    |
| `AWS_ROLE_ARN`                    | `arn:aws:iam::123456789012:role/github-deploy`                                                    |
| `ECR_REPOSITORY`                  | `tasks-api`                                                                                       |
| `ECS_CLUSTER`                     | `tasks`                                                                                           |
| `MIGRATION_TASK_FAMILY`           | `tasks-migrate`                                                                                   |
| `MIGRATION_NETWORK_CONFIGURATION` | `awsvpcConfiguration={subnets=[subnet-a,subnet-b],securityGroups=[sg-x],assignPublicIp=DISABLED}` |
| `WEB_BUCKET`                      | `tasks-web-123456789012`                                                                          |
| `CLOUDFRONT_DISTRIBUTION_ID`      | `E2ABC…`                                                                                          |
| `API_URL`                         | `https://api.example.com`                                                                         |
| `WEB_URL`                         | `https://tasks.example.com`                                                                       |

**AWS access goes through OIDC, with no stored keys.** GitHub's OIDC provider is trusted by
an IAM role whose trust policy only accepts this repository's `production` environment:

```json
"Condition": {
  "StringEquals": {
    "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
    "token.actions.githubusercontent.com:sub": "repo:andre007/dftm:environment:production"
  }
}
```

The role can push to the ECR repository, write the web bucket, invalidate the distribution,
register and run the migration task (plus `iam:PassRole` for its roles), and assume the CDK
bootstrap roles for `cdk deploy`. The infrastructure step will create it in CDK.
