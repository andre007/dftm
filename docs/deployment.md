# Deployment

One CDK stack, `DftmStack` (`infra/`), in `eu-north-1`, deployed by GitHub Actions.

```
browser ─► CloudFront ─┬─ /*      ─► S3 (React build, private)
                       └─ /api/*  ─► ALB ─► ECS Fargate (1 task) ─► RDS Postgres 17
```

- **One URL.** CloudFront serves the UI and the API (under `/api`, stripped by a CloudFront
  Function), so there's no CORS and no API URL to configure in the UI.
- **Only CloudFront reaches the API.** CloudFront sends a secret `X-Origin-Verify` header
  (generated in Secrets Manager); the ALB answers 403 to anything without it.
- **No NAT gateway.** Tasks run in public subnets and accept traffic only from the ALB. The
  database is in isolated subnets, encrypted, with credentials in Secrets Manager.
- **Zero-downtime deploys.** New tasks get traffic once `/live` passes; the ECS circuit
  breaker rolls back a release whose tasks never get healthy.

Cost: roughly $50–60 a month (ALB, RDS, Fargate, public IPv4).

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

This creates everything with the API scaled to zero (no image yet). Then set these
variables on the GitHub `production` environment, and the next merge to `main` releases:

| Variable         | Value                      |
| ---------------- | -------------------------- |
| `AWS_REGION`     | `eu-north-1`               |
| `AWS_ROLE_ARN`   | the `DeployRoleArn` output |
| `DEPLOY_ENABLED` | `true`                     |

The app is at the `AppUrl` output. Logs are in the `ApiLogGroupName` CloudWatch group.
Tear down with `npx cdk destroy --profile dataforest-ta`.

## Production next steps

- A domain and ACM certificate, so CloudFront reaches the ALB over HTTPS too.
- An internal ALB behind CloudFront VPC origins, so the API has no public hostname.
- WAF on CloudFront.
- Multi-AZ RDS, two or more tasks, autoscaling.
- A staging environment deployed before production.
- Alarms: 5xx rate, p95 latency, unhealthy hosts, RDS CPU and storage.
