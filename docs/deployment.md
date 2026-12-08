# Deployment

One CDK stack, `DftmStack` (`infra/`), in `eu-north-1`, deployed by GitHub Actions.

The architecture is in the [README](../README.md#system-architecture); decisions and trade-offs in [design-notes.md](design-notes.md). New
tasks get traffic only once `/live` passes, and the ECS circuit breaker rolls back a release
whose tasks never get healthy.

## Pipelines

| Workflow      | Runs on                                     | Does                                                         |
| ------------- | ------------------------------------------- | ------------------------------------------------------------ |
| `ci.yml`      | push to any branch but `main`, PRs          | format, lint, typecheck, tests, UI build, CDK synth, image   |
| `release.yml` | push to `main`                              | CI, then image + UI, migrations, deploy, smoke test, git tag |
| `deploy.yml`  | by hand with any tag, and called by Release | deploys an existing tag: no rebuild, no migrations           |

A release is tagged `vYYYYMMDD.<run>` only after a successful deploy. To roll back, run
**Actions → Deploy** with an earlier tag. Infrastructure changes are rolled back with a
revert PR, not by redeploying an old tag.

AWS access is OIDC only: the stack's deploy role trusts this repo's `production`
environment, with no stored keys.

## Migrations

Run by Release from the new image, as a one-off ECS task, before the deploy. They are
**forward-only and backward-compatible**: the release in production must keep working on
the new schema, so deploying an older tag never touches the database. Breaking changes are
split across releases (add, backfill, then drop). `down` is for local use only.

## First deploy

With the AWS profile `dataforest-ta` (CDK already bootstrapped):

```bash
cd infra && npx cdk deploy --profile dataforest-ta -c initial=true
```

This creates everything with the API scaled to zero (no image yet). Then, in the GitHub repo:

| Where                                                                 | Variable         | Value                      |
| --------------------------------------------------------------------- | ---------------- | -------------------------- |
| Environment `production` (Settings → Environments)                    | `AWS_REGION`     | `eu-north-1`               |
| Environment `production`                                              | `AWS_ROLE_ARN`   | the `DeployRoleArn` output |
| **Repository** variables (Settings → Secrets and variables → Actions) | `DEPLOY_ENABLED` | `true`                     |

`DEPLOY_ENABLED` must be a repository variable: Release checks it in a job-level `if`, which
runs before the job attaches its environment. Protect `main` with the required checks
`verify` and `image`. The next merge to `main` releases.

The deploy role trusts GitHub's immutable OIDC subject,
`repo:andre007@4396231/dftm@1486795326:environment:production` (owner and repo ids, so it
survives renames). A fork or a new repo must change it in `infra/lib/app-stack.ts`. CI can't
fix its own trust, so that change is deployed once from a laptop.

The app is at the `AppUrl` output. Logs are in the `ApiLogGroupName` CloudWatch group.
Tear down with `npx cdk destroy --profile dataforest-ta`.

Production next steps are in [design-notes.md](design-notes.md#production-next-steps).
