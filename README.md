# dftm

## API notes

### `GET /tasks`: pagination

The response body is a plain JSON array of tasks, newest first, as the spec requires.
Paging is optional and uses response headers, so a plain `GET /tasks` behaves like "list all tasks":

- Without query parameters, up to **100** tasks are returned. 100 is also the most one request can return.
- `?limit=N` (1–100) asks for a smaller page.
- If more tasks exist, the response has an `X-Next-Token` header. Send it back as
  `?nextToken=<value>` to get the next page. On the last page the header is absent.
- The token is opaque. A malformed one gets `400 Bad Request`.

The API is **same-origin by design, so there is no CORS.** In AWS, CloudFront serves the UI and
the API (under `/api`) from one host; locally the Vite dev server proxies `/api` the same way.
Browsers never call the API cross-origin, so it sends no `Access-Control-*` headers, which is
also less to discover. CORS would only come back if another frontend domain had to call it.

## Observability: logging

Principle: **rich inside, opaque outside.** Logs must be enough to diagnose a vague user
complaint, but nothing the API returns should help someone map or fingerprint it.

### Format

One JSON object per line on stdout (NDJSON), with OpenTelemetry-style field names, so
CloudWatch Logs Insights, Grafana Loki or Datadog can query fields directly. Where logs are
shipped is an infra decision (awslogs/FireLens today, an OTel Collector later); the app doesn't change.
Locally, `npm run dev:api` pretty-prints the same lines.

Two kinds of lines, all carrying the request's `req_id`:

- **Events**, logged where they happen through the request-scoped logger, which the DI
  container injects (`logger` in the cradle, bound to `request.log`). For example, `CreateTask`
  logs `{"task.id": "…", "msg": "task created"}`. To find the task, look up the id; to find the
  request, filter by `req_id`.
- **One summary line per request**, written when the response is finished, whatever the outcome
  (`api/src/http/requestLogging.ts`). It is always the last line for that `req_id`:

```json
{
  "level": "warn",
  "time": "2026-12-07T15:48:28.111Z",
  "msg": "request completed",
  "service.name": "tasks-api",
  "service.version": "abc1234",
  "deployment.environment": "production",
  "req_id": "18c9d410-…",
  "http.request.method": "POST",
  "http.route": "/tasks",
  "url.path": "/tasks",
  "http.response.status_code": 400,
  "duration_ms": 3.12,
  "http.request.body": {
    "type": "object",
    "fields": {
      "title": {
        "type": "string",
        "len": 9,
        "cp": 9,
        "ws_edge": false,
        "cc": 1,
        "sur": 0,
        "nfc": true,
        "visible": true
      },
      "description": { "type": "missing" }
    }
  },
  "http.request.body.size": 21,
  "http.request.body.hmac": "81efc2b6…"
}
```

The `http.request.body*` fields appear only when the status is 4xx or 5xx (see below).

| Status | Summary level | Event line before the summary                                                               |
| ------ | ------------- | ------------------------------------------------------------------------------------------- |
| 2xx    | info          | whatever the use case logs, e.g. `task created` with `task.id`                              |
| 4xx    | warn          | `request rejected` with `error.kind`, `error.message` (the rule that failed, not the value) |
| 5xx    | error         | `request failed` with `err: { type, code, message, stack }`                                 |

A failed readiness probe logs `readiness check failed` with `health.check` and `err`.

`LOG_LEVEL` sets the threshold (default `info`).

### From a complaint to the log line

- Every response has an `X-Request-Id` header, and every error body has the same value as `ref`.
  The UI shows it ("Something went wrong, ref 9f1c…"), so a support request comes with the key.
- An incoming `X-Request-Id` (from the UI or a gateway) is reused only if it's a UUID, so a
  client can't inject text into log lines.
- Without a ref, the summary line still lets you filter by time, route and status.

### What is never logged

Request and response bodies, task titles and descriptions, query strings (they carry
`nextToken`), credentials and cookies (also redacted as defence in depth), and error fields
other than type, code, message and stack. For example, Postgres's `detail` can quote row values.

Instead of the body, a failed request (4xx or 5xx) gets a **fingerprint**: which fields were present and their types,
lengths in UTF-16 units and in characters, and one flag per rule the API enforces (edge
whitespace, control characters, lone surrogates, NFC, visible characters). The names of
unexpected keys are not logged, only their count. That is usually enough to reproduce a
failure with a test, without reading what the user wrote. With `LOG_BODY_HMAC_KEY` set, a keyed
hash (HMAC-SHA256) of the body is added as well. It shows whether two requests carried the same
payload, but can't be reversed or brute-forced without the key. Successful requests skip both,
so the hashing costs nothing on the normal path.

### Not discoverable from outside

- 5xx bodies are always `Internal Server Error` plus `ref`: no SQL, codes, stack or library names.
- 404s are generic and don't echo the method or path.
- No `Server` or `X-Powered-By` header. The service version appears only in logs.
- `/health` reports only `ok` or `down` per dependency. The cause goes to the log line.

### Future: capturing bodies of failed requests (designed, not built)

For crashes the fingerprint can't explain, the full body of **5xx requests only** would be
written, encrypted with KMS, to a dedicated S3 bucket keyed by `req_id`. The bucket would have
a 7-day lifecycle rule and a narrow, audited IAM role. The log line would hold only a pointer to
the object. Access to logs then never means access to user content.
