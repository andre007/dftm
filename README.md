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

If the UI is served from a different origin, set `CORS_ORIGINS` (comma-separated). That enables
CORS and exposes `X-Next-Token` to the browser. CORS is off by default.
