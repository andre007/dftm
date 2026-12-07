import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { InvalidCursorError, TaskValidationError, type Task } from '../../domain/task';
import { buildTestApp, type TestApp } from '../../test/app';
import { testConfig } from '../../test/fixtures';

const task: Task = {
  id: '00000000-0000-4000-8000-000000000001',
  title: 'Write the README',
  description: '',
  createdAt: '2026-12-07T12:00:00.000Z',
};

let t: TestApp;
beforeEach(async () => {
  t = await buildTestApp();
});
afterEach(async () => {
  await t.app.close();
});

const get = (url: string) => t.app.inject({ method: 'GET', url });
const post = (payload: unknown, headers: Record<string, string> = {}) =>
  t.app.inject({
    method: 'POST',
    url: '/tasks',
    headers: { 'content-type': 'application/json', ...headers },
    payload: typeof payload === 'string' ? payload : JSON.stringify(payload),
  });

describe('GET /tasks', () => {
  it('returns an empty JSON array when there are no tasks', async () => {
    t.repo.getTasks.mockResolvedValue({ data: [] });

    const res = await get('/tasks');

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
    expect(res.headers['x-next-token']).toBeUndefined();
    expect(t.repo.getTasks).toHaveBeenCalledWith({ limit: 100, nextToken: undefined });
  });

  it('returns the tasks as a bare array and the next-page token in a header', async () => {
    t.repo.getTasks.mockResolvedValue({ data: [task], nextToken: 'abc' });

    const res = await get('/tasks?limit=1&nextToken=prev');

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([task]);
    expect(res.headers['x-next-token']).toBe('abc');
    expect(t.repo.getTasks).toHaveBeenCalledWith({ limit: 1, nextToken: 'prev' });
  });

  it('omits the token header on the last page', async () => {
    t.repo.getTasks.mockResolvedValue({ data: [task] });

    const res = await get('/tasks?limit=100');

    expect(res.statusCode).toBe(200);
    expect(res.headers['x-next-token']).toBeUndefined();
  });

  it('does not serialize fields outside the response schema', async () => {
    t.repo.getTasks.mockResolvedValue({ data: [{ ...task, secret: 'x' } as Task] });

    const res = await get('/tasks');

    expect(res.json<Record<string, unknown>[]>()[0]).not.toHaveProperty('secret');
  });

  it.each([
    ['limit=0', /limit must be >= 1/],
    ['limit=101', /limit must be <= 100/],
    ['limit=abc', /limit must be integer/],
    ['nextToken=', /nextToken must not have fewer than 1 characters/],
    ['unknown=1', /must not have additional properties/],
  ])('rejects ?%s with 400', async (query, message) => {
    const res = await get(`/tasks?${query}`);

    expect(res.statusCode).toBe(400);
    expect(res.json<{ message: string }>().message).toMatch(message);
    expect(t.repo.getTasks).not.toHaveBeenCalled();
  });

  it('maps an invalid cursor to 400', async () => {
    t.repo.getTasks.mockRejectedValue(new InvalidCursorError());

    const res = await get('/tasks?nextToken=garbage');

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Invalid nextToken',
      ref: res.headers['x-request-id'],
    });
  });

  it('hides internal errors behind a generic 500', async () => {
    t.repo.getTasks.mockRejectedValue(new Error('relation "tasks" does not exist'));

    const res = await get('/tasks');

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal Server Error',
      ref: res.headers['x-request-id'],
    });
  });
});

describe('POST /tasks', () => {
  it('creates a task and returns 201', async () => {
    t.repo.createTask.mockResolvedValue(task);

    const res = await post({ title: 'Write the README', description: 'soon' });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual(task);
    expect(t.repo.createTask).toHaveBeenCalledWith({
      title: 'Write the README',
      description: 'soon',
    });
  });

  it.each([
    ['a missing title', {}, /must have required properties title/],
    ['an empty title', { title: '' }, /title must not have fewer than 1 characters/],
    ['a whitespace-only title', { title: '   ' }, /body\/title must contain visible characters/],
    ['a non-string title', { title: 42 }, /title must be string/],
    [
      'a too long title',
      { title: 'x'.repeat(201) },
      /title must not have more than 200 characters/,
    ],
    ['a too long description', { title: 'a', description: 'x'.repeat(1025) }, /description/],
    ['an unknown field', { title: 'a', done: true }, /must not have additional properties/],
  ])('rejects %s with 400', async (_label, payload, message) => {
    const res = await post(payload);

    expect(res.statusCode).toBe(400);
    expect(res.json<{ message: string }>().message).toMatch(message);
    expect(t.repo.createTask).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON with 400', async () => {
    const res = await post('{"title":');
    expect(res.statusCode).toBe(400);
  });

  it('rejects prototype poisoning with 400', async () => {
    const res = await post('{"title":"a","__proto__":{"admin":true}}');
    expect(res.statusCode).toBe(400);
    expect(t.repo.createTask).not.toHaveBeenCalled();
  });

  it('rejects an unsupported content type with 415', async () => {
    const res = await post('<title>a</title>', { 'content-type': 'application/xml' });
    expect(res.statusCode).toBe(415);
  });

  it('rejects bodies over 16 KB with 413', async () => {
    const res = await post({ title: 'a', description: 'x'.repeat(17 * 1024) });
    expect(res.statusCode).toBe(413);
  });

  it('stores trimmed values', async () => {
    t.repo.createTask.mockResolvedValue(task);

    const res = await post({ title: '  Write the README  ', description: ' soon ' });

    expect(res.statusCode).toBe(201);
    expect(t.repo.createTask).toHaveBeenCalledWith({
      title: 'Write the README',
      description: 'soon',
    });
  });

  it.each([
    ['id', { title: 'a', id: '00000000-0000-4000-8000-000000000009' }],
    ['createdAt', { title: 'a', createdAt: '1999-01-01T00:00:00.000Z' }],
  ])('rejects a client-supplied %s with 400', async (_field, payload) => {
    const res = await post(payload);

    expect(res.statusCode).toBe(400);
    expect(t.repo.createTask).not.toHaveBeenCalled();
  });

  it('accepts a null description as absent', async () => {
    t.repo.createTask.mockResolvedValue(task);

    const res = await post({ title: 'a', description: null });

    expect(res.statusCode).toBe(201);
    expect(t.repo.createTask).toHaveBeenCalledWith({ title: 'a' });
  });

  // The shared schema rejects these before the use case runs ("body/..." comes from the
  // schema; the use case's own messages have no prefix).
  it.each([
    ['an empty description', { title: 'a', description: '' }, 'body/description must not be empty'],
    [
      'a whitespace-only description',
      { title: 'a', description: '  \n ' },
      'body/description must contain visible characters',
    ],
    [
      'a NUL in the description',
      { title: 'a', description: 'a\u0000' },
      'body/description must not contain control characters other than newline and tab',
    ],
    [
      'a NUL in the title',
      { title: 'a\u0000b' },
      'body/title must be a single line without control characters',
    ],
    ['a lone surrogate', { title: '\ud800' }, 'body/title contains invalid Unicode'],
    ['an invisible-only title', { title: '\u200b' }, 'body/title must contain visible characters'],
    [
      'a multi-line title',
      { title: 'line 1\nline 2' },
      'body/title must be a single line without control characters',
    ],
  ])('rejects %s early with a clear 400', async (_label, payload, message) => {
    const res = await post(payload);

    expect(res.statusCode).toBe(400);
    expect(res.json<{ message: string }>().message).toMatch(message);
    expect(t.repo.createTask).not.toHaveBeenCalled();
  });

  it('accepts a title with a trailing newline and stores it trimmed', async () => {
    t.repo.createTask.mockResolvedValue(task);

    const res = await post({ title: ' Write the README\n' });

    expect(res.statusCode).toBe(201);
    expect(t.repo.createTask).toHaveBeenCalledWith({ title: 'Write the README' });
  });

  it('maps a domain validation error to 400', async () => {
    t.repo.createTask.mockRejectedValue(new TaskValidationError('title must not be blank'));

    const res = await post({ title: 'a' });

    expect(res.statusCode).toBe(400);
    expect(res.json<{ message: string }>().message).toBe('title must not be blank');
  });

  it('maps a database check violation to 400', async () => {
    t.repo.createTask.mockRejectedValue(
      Object.assign(new Error('violates check'), { code: '23514' }),
    );

    const res = await post({ title: 'a' });

    expect(res.statusCode).toBe(400);
    expect(res.json<{ message: string }>().message).toBe('Request violates a data constraint');
  });
});

describe('CORS', () => {
  it('is off by default', async () => {
    t.repo.getTasks.mockResolvedValue({ data: [], nextToken: 'abc' });

    const res = await t.app.inject({
      method: 'GET',
      url: '/tasks',
      headers: { origin: 'https://ui.example.com' },
    });

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('when origins are configured, allows them and exposes the token header', async () => {
    await t.app.close();
    t = await buildTestApp({
      config: { ...testConfig, cors: { origins: ['https://ui.example.com'] } },
    });
    t.repo.getTasks.mockResolvedValue({ data: [], nextToken: 'abc' });

    const res = await t.app.inject({
      method: 'GET',
      url: '/tasks',
      headers: { origin: 'https://ui.example.com' },
    });

    expect(res.headers['access-control-allow-origin']).toBe('https://ui.example.com');
    expect(res.headers['access-control-expose-headers']).toBe('x-next-token');
  });
});
