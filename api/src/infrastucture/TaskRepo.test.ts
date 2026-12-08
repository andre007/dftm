import { afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import knex from 'knex';
import { createTracker, MockClient, type Tracker } from 'knex-mock-client';
import type { TaskRow } from '../db/tables';
import { InvalidCursorError } from '../domain/task';
import { makeRow } from '../test/fixtures';
import { KnexTaskRepo } from './TaskRepo';

const db = knex({ client: MockClient, dialect: 'pg' });
const repo = new KnexTaskRepo({ db });
let tracker: Tracker;

const dbReturnsOnRead = (rows: TaskRow[]) => tracker.on.select('tasks').responseOnce(rows);
const dbReturnsOnInsert = (rows: TaskRow[]) => tracker.on.insert('tasks').responseOnce(rows);
const asTask = (row: TaskRow) => ({
  id: row.id,
  title: row.title,
  description: row.description ?? '',
  createdAt: row.created_at.toISOString(),
});
const token = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

beforeAll(() => {
  tracker = createTracker(db);
});

afterEach(() => {
  tracker.reset();
});

describe('getTasks', () => {
  it('returns an empty page without a token when there are no tasks', async () => {
    dbReturnsOnRead([]);

    await expect(repo.getTasks({ limit: 10 })).resolves.toEqual({ data: [] });
  });

  it('maps rows to tasks, turning a NULL description into an empty string', async () => {
    const withDescription = makeRow({ title: 'a', description: 'details' });
    const withoutDescription = makeRow({ title: 'b', description: null });
    dbReturnsOnRead([withDescription, withoutDescription]);

    const page = await repo.getTasks({ limit: 10 });

    expect(page.data).toEqual([
      {
        id: withDescription.id,
        title: 'a',
        description: 'details',
        createdAt: withDescription.created_at.toISOString(),
      },
      {
        id: withoutDescription.id,
        title: 'b',
        description: '',
        createdAt: withoutDescription.created_at.toISOString(),
      },
    ]);
  });

  it('returns no token when the page is exactly full', async () => {
    const rows = [makeRow(), makeRow()];
    dbReturnsOnRead(rows);

    const page = await repo.getTasks({ limit: 2 });

    expect(page.data).toEqual(rows.map(asTask));
    expect(page).not.toHaveProperty('nextToken');
  });

  it('returns at most `limit` tasks and a token when more exist', async () => {
    const rows = [makeRow(), makeRow(), makeRow()];
    dbReturnsOnRead(rows);

    const page = await repo.getTasks({ limit: 2 });

    expect(page.data).toEqual(rows.slice(0, 2).map(asTask));
    expect(page.nextToken).toEqual(expect.any(String));
  });

  it('accepts its own token to fetch the next page, which ends without a token', async () => {
    const [first, second, third] = [makeRow(), makeRow(), makeRow()];
    dbReturnsOnRead([first, second, third]);
    const page1 = await repo.getTasks({ limit: 2 });

    dbReturnsOnRead([third]);
    const page2 = await repo.getTasks({ limit: 2, nextToken: page1.nextToken });

    expect(page2).toEqual({ data: [asTask(third)] });
  });

  it.each([
    ['not base64 JSON', 'garbage'],
    ['JSON that is not an object', token('x')],
    ['a missing id', token({ createdAt: '2026-12-07T12:00:00Z' })],
    ['a non-uuid id', token({ createdAt: '2026-12-07T12:00:00Z', id: '1 OR 1=1' })],
    ['a non-string date', token({ createdAt: 1, id: makeRow().id })],
    ['an unparseable date', token({ createdAt: 'yesterday', id: makeRow().id })],
  ])('rejects a token with %s and does not query', async (_label, nextToken) => {
    await expect(repo.getTasks({ limit: 2, nextToken })).rejects.toThrow(InvalidCursorError);
    expect(tracker.history.select).toHaveLength(0);
  });
});

describe('createTask', () => {
  it('returns the created task as stored by the database', async () => {
    const row = makeRow({ title: 'Write the README', description: 'soon' });
    dbReturnsOnInsert([row]);

    await expect(
      repo.createTask({ title: 'Write the README', description: 'soon' }),
    ).resolves.toEqual(asTask(row));
  });

  it('returns an empty description when none was stored', async () => {
    dbReturnsOnInsert([makeRow({ description: null })]);

    const task = await repo.createTask({ title: 'a' });

    expect(task.description).toBe('');
  });

  it('fails if the database returns no row', async () => {
    dbReturnsOnInsert([]);

    await expect(repo.createTask({ title: 'a' })).rejects.toThrow('Insert returned no row');
  });
});
