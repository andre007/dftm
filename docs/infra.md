# Infrastructure (AWS, CDK)

One CDK stack, `DftmStack` in `infra/`, region `eu-north-1`. It's built for simple operations:
one URL, no servers to patch, no credentials to handle, and `cdk destroy` to tear it all down.

```
browser ─► CloudFront (HTTPS, CDN) ─┬─ /*      ─► S3 bucket (React build, private)
                                    └─ /api/*  ─► ALB ─► ECS Fargate (1 task) ─► RDS Postgres
```

## What's in it

| Piece    | What                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| Network  | A VPC with 2 AZs: public subnets for the ALB and tasks, isolated subnets for the database. No NAT gateway. |
| API      | `ApplicationLoadBalancedFargateService`: an ALB and an ECS service with 1 task (0.25 vCPU, 512 MB).        |
| Database | RDS Postgres 17, `db.t4g.micro`, single-AZ, 20 GB, encrypted, 7-day backups, not public.                   |
| Secrets  | The DB credentials and the log HMAC key are generated in Secrets Manager and injected into the task.       |
| UI + CDN | A private S3 bucket served by CloudFront (Origin Access Control). `/api/*` goes to the ALB, uncached.      |
| Images   | An ECR repository with immutable tags, scan on push, and the last 30 images kept.                          |
| Logs     | One CloudWatch log group (`ApiLogGroupName` output), 14-day retention, JSON lines.                         |
| CI       | GitHub's OIDC provider and a deploy role that only this repo's `production` environment can assume.        |

**Why these choices:**

- **One URL.** CloudFront serves both the UI and the API (under `/api`, with the prefix
  stripped by a CloudFront Function, so the API keeps its own paths). The browser sees one
  origin: no CORS, and no API URL to configure in the UI.
- **The ALB** gives CloudFront a fixed origin while tasks come and go. It also makes
  deploys zero-downtime: a new task gets traffic only once `/live` passes, and the old one
  is drained (30 s) before it stops. With the deployment circuit breaker, a release whose
  tasks never get healthy is rolled back by ECS itself.
- **Only CloudFront can reach the ALB.** The ALB has a public hostname, guarded twice:
  - **Network:** its security group admits only the AWS-managed prefix list
    `com.amazonaws.global.cloudfront.origin-facing`. A tiny custom resource looks up the
    list's id at deploy time, so `cdk synth` still needs no AWS credentials.
  - **Application:** that prefix list covers every CloudFront distribution, not just ours.
    So our distribution also sends an `X-Origin-Verify` header with a secret value. The ALB
    listener forwards only when the header matches and answers `403 Forbidden` to anything
    else.

  The header value is generated in Secrets Manager (`OriginVerifySecret`), and CloudFormation
  resolves it at deploy time, so it's never in the repo or the template. Rotation isn't
  automated. CloudFormation re-reads a secret only when the resource using it changes, so to
  rotate, replace the secret in CDK (for example, a new construct id) and deploy: CloudFront
  and the ALB switch together.
  The prefix list counts as about 55 rules against the security group's quota of 60, which
  is fine because it's the ALB's only inbound rule.

- **No NAT gateway.** It costs more than the rest of the network, so tasks run in public
  subnets with a public IP to reach ECR, Secrets Manager and CloudWatch. Their security group
  only accepts traffic from the ALB. The database has no route to the internet at all.
- **Its own small VPC** instead of the account's default one. Looking up the default VPC
  would make `cdk synth` need AWS credentials (and commit the account id). Our own VPC is
  four lines with no NAT, and `cdk destroy` removes it.
- **TLS to Postgres with verification.** The image ships Amazon's RDS CA bundle
  (`NODE_EXTRA_CA_CERTS`), and the API connects with `DB_SSL=true`.
- **Task data is encrypted at rest and in transit.** RDS storage, backups and snapshots
  are encrypted with KMS (the AWS-managed key). Browser to CloudFront and API to Postgres
  are TLS. One hop isn't yet: CloudFront to the ALB is plain HTTP, because the ALB needs a
  certificate, and that needs a domain (first item in the next steps). People with database
  access can still read the rows; that's limited
  by IAM and the network (no public endpoint, credentials only in Secrets Manager).
  Field-level encryption, with keys the application holds, would be added for sensitive PII.

**Cost:** roughly $50–60 a month, or about $13 a week. Most of it is the ALB, the RDS
instance, the Fargate task and public IPv4 addresses. CloudFront and S3 stay within the free
tier at this traffic.

## First deploy (once, from a laptop)

Prerequisites: the AWS CLI profile `dataforest-ta` (region `eu-north-1`), CDK bootstrapped in
that account and region (done: `CDKToolkit` exists), and `npm ci` at the repo root.

```bash
cd infra
```

```bash
npx cdk deploy --profile dataforest-ta -c initial=true
```

`initial=true` creates everything with the API scaled to zero, because no image exists yet.
It takes about 15 minutes, mostly for RDS and CloudFront. At the end it prints the outputs.
Then in GitHub, under Settings → Environments → `production` → Variables, set:

| Variable         | Value                      |
| ---------------- | -------------------------- |
| `AWS_REGION`     | `eu-north-1`               |
| `AWS_ROLE_ARN`   | the `DeployRoleArn` output |
| `DEPLOY_ENABLED` | `true`                     |

The next merge to `main` releases. The Release workflow builds and pushes the image,
uploads the UI, runs the migrations, deploys with `imageTag`, and smoke-tests
`<AppUrl>/api/health`.

**Where's the app?** At the `AppUrl` output (`https://dxxxx.cloudfront.net`). It's also
linked from the `production` environment on the repo page and in each deploy's run summary.

## Day to day

- **Deploy:** merge to `main`. There's nothing to run by hand. Don't run `cdk deploy`
  manually: it refuses to run without `-c imageTag=<tag>`, so it can't scale the API to zero
  by accident.
- **Roll back:** Actions → Deploy → the previous tag (see [ci-cd.md](ci-cd.md)).
- **Logs:** CloudWatch Logs Insights on the `ApiLogGroupName` group, for example:

  ```
  fields @timestamp, level, msg, `http.route`, `http.response.status_code`, duration_ms
  | filter req_id = "9f1c…"
  | sort @timestamp asc
  ```

- **Migrations:** they run in the Release workflow as a one-off task. Their logs are in the
  same group, under `migrate/`.
- **Database access:** none from outside, by design. Anything you'd do by hand goes through
  a migration.
- **Tear down:** `npx cdk destroy --profile dataforest-ta`. RDS leaves a final snapshot (delete
  it in the console if you don't need it). Buckets, images and logs are deleted.

## Production next steps (deliberately left out)

- **A domain and certificate** (Route 53 + ACM) instead of the CloudFront hostname. With an
  ACM certificate on the ALB, CloudFront reaches the API over HTTPS too, so the last
  unencrypted hop goes away.
- **A fully private ALB**: CloudFront VPC origins with an internal ALB in private subnets,
  so the API has no public hostname at all (today it has one, but only CloudFront gets through).
- **WAF** on CloudFront (rate limiting, managed rule sets).
- **High availability:** Multi-AZ RDS, two or more tasks, autoscaling on CPU and request count.
- **Private subnets with NAT or VPC endpoints** for the tasks.
- **Separate staging**: a second stack and environment, deployed before production.
- **Alarms and dashboards:** 5xx rate, p95 latency, unhealthy hosts, RDS CPU and storage.
- **RDS Proxy or IAM auth** once there are more tasks than the instance has connections.
