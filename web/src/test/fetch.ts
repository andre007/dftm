import { jest } from '@jest/globals';

interface FakeResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

/** A minimal Response: what our client reads (ok, status, json, headers.get). */
export const response = ({ status = 200, body, headers = {} }: FakeResponse = {}) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  }) as unknown as Response;

export function mockFetch() {
  const fetchMock = jest.fn<typeof fetch>();
  globalThis.fetch = fetchMock;
  return fetchMock;
}
