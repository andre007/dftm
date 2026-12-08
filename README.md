# Tasks: API, UI and AWS deployment

[![Release](https://github.com/andre007/dftm/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/andre007/dftm/actions/workflows/release.yml)

**Live:** [UI](https://d27qx2c322bocw.cloudfront.net/) ·
[`GET /health`](https://d27qx2c322bocw.cloudfront.net/health). The API is served under `/api`,
e.g. `https://d27qx2c322bocw.cloudfront.net/api/tasks`; `/health` also answers at the root.

## Setup

Needs Node 22 (`.nvmrc`) and Docker. Docker Compose is the recommended way to run Postgres.

```bash
npm ci
cp .env.example .env                    # fill in POSTGRES_* and the matching DB_*, DB_SSL=false
docker compose up -d --wait postgres    # or: npm run db:up
npm run db:migrate
npm run dev:api                         # API on http://localhost:3000
npm run dev:web                         # UI on http://localhost:5173, proxies /api to the API
```

**Tests:** `npm test` runs every workspace and fails if API coverage drops under 80%. The
coverage report is at `api/coverage/lcov-report/index.html`.

**Deployment:** every merge to `main` tests, builds, migrates and deploys; the first deploy
is one `cdk deploy` from a laptop. See [docs/deployment.md](docs/deployment.md).

**Assumptions, unfinished work and next steps:** [docs/design-notes.md](docs/design-notes.md).

## System Architecture

The system diagram is as follows:

```mermaid
flowchart LR
  browser([Browser]) -->|HTTPS| cf[CloudFront]
  cf -->|"/*"| s3[(S3: React build)]
  cf -->|"/api/*, /health + secret header"| alb[ALB]
  subgraph vpc["VPC (no NAT)"]
    alb --> api[ECS Fargate: API]
    api --> db[(RDS Postgres 17<br/>isolated subnets)]
  end
  secrets[Secrets Manager] -.->|credentials, keys| api
  api -.->|JSON logs| cw[CloudWatch Logs]
  ecr[(ECR)] -.->|image| api
  subgraph gha[GitHub Actions]
    ci[CI] --> release[Release]
  end
  release -->|"OIDC role: image"| ecr
  release -->|UI build| s3
  release -->|"migrate task, cdk deploy"| api
```

- **CloudFront:** the one HTTPS entry for the UI and, under `/api` (plus `/health`), the API.
  Same origin, so no CORS and no API URL to configure.
- **S3:** holds the React build, private to CloudFront.
- **ALB:** a stable origin while tasks come and go; it health-checks `/live` for
  zero-downtime deploys, and forwards only requests carrying CloudFront's secret header.
- **ECS Fargate:** runs the API container (Fastify) with no servers to patch, unlike EC2. Its
  circuit breaker rolls back a release that never gets healthy.
- **RDS Postgres:** stores tasks. Encrypted, in isolated subnets with no internet route.
- **Secrets Manager:** database credentials, the log HMAC key and the CloudFront header
  value, so none sit in code or CI.
- **CloudWatch Logs:** one JSON line per request, tied by `req_id`
  ([docs/observability.md](docs/observability.md)).
- **ECR:** release images, one immutable tag per release.
- **GitHub Actions:** CI on every push; on `main`, Release runs CI, then image and UI,
  migrations, deploy and a git tag. It reaches AWS through OIDC, with no stored keys.
- **No NAT gateway:** it would cost more than the rest of the network. Tasks get a public IP
  but accept traffic only from the ALB.

Fargate was chosen over EC2 for the following reasons:

1.  Much less operational overhead; rollbacks on a failed deploy come almost out of the box.
2.  We already operate with containers, so this is almost "we have a task definition".
3.  Scalability can be addressed easily, as discussed below.

Every successful deployment results in a tag. The tag can later be used to deploy a previous version, which addresses the all too common case of a bug slipping through tests and needing a revert PR.

### Scaling to 10x traffic

- The API is stateless: ECS autoscaling on CPU and request count, at least 2 tasks in 2 AZs.
- The database is the limit: a larger instance (maybe even Multi-AZ). Add RDS Proxy when connection growth dictates it. The system is already built so that it can easily be split into command and query instances, and query instances can be configured to hit read-only replicas for `GET /tasks`. Keyset paging keeps every page constant-cost.
- **Health polling:** every open tab polls `/health`, and we want it to mean "ready to accept
  requests", not just "online", so it keeps its DB check. To stop that check scaling with
  users, I would have each task probe the DB in the background every few seconds and make
  `/health` return the cached result (503 if stale), cache it in CloudFront for about 2 s, and
  pause polling in hidden tabs in the UI. DB load would then stay constant per task, whatever
  the traffic.

### Observability

- **Logs** (built): structured JSON in CloudWatch, searchable by `req_id`, which users see as
  `ref` in errors.
- **Monitoring:** CloudWatch alarms on ALB 5xx rate, p95 latency, unhealthy hosts and RDS
  CPU, connections and storage, sent to Slack or PagerDuty.
- **Errors and traces:** Sentry in the API and UI, tagged with `req_id`; OpenTelemetry
  traces to X-Ray.

## AI usage

I used Claude for scaffolding, the CDK stack and workflows, tests, and as a reviewer to
challenge design choices. One of the examples when I corrected AI - the normalization and validation flow of user input
was tightly coupled with the `CreateTask` use case, without clean way of reusing well tested approach.
