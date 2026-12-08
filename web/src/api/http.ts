/** A failed API call, with a message fit to show the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    /** The API's request id, so a complaint can be matched to a log line. */
    readonly ref?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function request(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch (err) {
    if (init?.signal?.aborted) throw err;
    throw new ApiError("Can't reach the server");
  }
  if (!res.ok) throw await toApiError(res);
  return res;
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { message?: unknown; ref?: unknown };
    if (typeof body.message === 'string') {
      return new ApiError(
        body.message,
        res.status,
        typeof body.ref === 'string' ? body.ref : undefined,
      );
    }
  } catch {
    // Not JSON (e.g. a proxy error page): fall through to a generic message.
  }
  return new ApiError(`Request failed (${res.status})`, res.status);
}
