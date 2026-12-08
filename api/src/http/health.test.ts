import { afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import knex from 'knex';
import { createTracker, MockClient, type Tracker } from 'knex-mock-client';
import { createDbProbe } from './health';

const db = knex({ client: MockClient, dialect: 'pg' });
let tracker: Tracker;
beforeAll(() => {
  tracker = createTracker(db);
});
afterEach(() => {
  tracker.reset();
});

describe('createDbProbe', () => {
  it('runs select 1', async () => {
    tracker.on.any('select 1').response([{ '?column?': 1 }]);
    await expect(createDbProbe({ db })()).resolves.toBeUndefined();
    expect(tracker.history.all[0]?.sql).toBe('select 1');
  });

  it('rejects when the query fails', async () => {
    tracker.on.any('select 1').simulateError('connection refused');
    await expect(createDbProbe({ db })()).rejects.toThrow('connection refused');
  });
});
