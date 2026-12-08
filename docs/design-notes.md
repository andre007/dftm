# Design notes

## Decisions and trade-offs

- **Keyset paging.** `GET /tasks` returns a plain array, newest first, at most 100 per
  request. More pages come through the `X-Next-Token` header, an opaque cursor over
  `(created_at, id)` backed by an index, so every page costs the same however deep. The UI
  loads them with infinite scroll.
- **One set of input rules.** Title and description rules (well-formed Unicode, NFC, trim,
  control characters, visible text, length) live in `shared/` and run in both the API and the
  form, so the form never accepts what the API rejects.
- **Logs: rich inside, opaque outside.** One JSON line per request with `req_id`, which the
  client sees as `X-Request-Id` and as `ref` in error bodies. Bodies and task text are never
  logged; failed requests get a fingerprint and a keyed hash instead
  ([observability.md](observability.md)).
- **Migrations** run from the new image as a one-off ECS task before the deploy. They're
  forward-only and backward-compatible (expand, then contract in a later release), so any
  earlier release still runs on the new schema ([deployment.md](deployment.md#migrations)).
- **Rollback** is the Deploy workflow run with an earlier release tag.
- **No NAT gateway**, because it would cost more than the rest of the network. Tasks get a
  public IP but accept traffic only from the ALB. The whole stack costs about $50–60 a month.

## Assumptions

- No authentication or users: the spec has none, so all tasks are shared.
- "List all tasks" is paged; a plain `GET /tasks` returns the 100 newest. Tasks can't be
  edited or deleted.
- A task also has an optional `description`. Limits: title 200, description 1024 characters.
- The UI's health badge uses `/health`, which includes a database check, so "down" means the
  app can't serve tasks. `/live` is the process-only check the load balancer uses.

## Not done

- No idempotency key on `POST /tasks`: a retried request can create a duplicate.
- UI tests are component tests (Jest, jsdom), with no browser end-to-end tests.
- Single AZ and one task: fine for a demo, not for production.

## Production next steps

- A domain with ACM certificates, so CloudFront reaches the ALB over HTTPS too.
- An internal ALB behind CloudFront VPC origins, so the API has no public hostname; tasks in
  private subnets with VPC endpoints.
- WAF on CloudFront (rate limiting, managed rules).
- Multi-AZ RDS, two or more tasks, autoscaling.
- A staging stack deployed before production.
- Alarms, error tracking and tracing (see the README's observability answer), and sampling of
  `/live` log lines.
- Idempotency keys on `POST /tasks`.
- Field-level encryption, if tasks ever hold sensitive data.
- Live updates (SSE or WebSocket), if other users' tasks should appear without a reload.
