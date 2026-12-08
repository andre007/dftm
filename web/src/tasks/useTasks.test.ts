import { describe, expect, it } from '@jest/globals';
import type { TaskDto } from '@dftm/shared';
import { prependTask } from './useTasks';

const task = (id: string): TaskDto => ({ id, title: id, description: '', createdAt: '' });

describe('prependTask', () => {
  it('adds the task to the top of the first page and keeps existing objects', () => {
    const a = task('a');
    const b = task('b');
    const secondPage = { tasks: [b] };
    const data = {
      pages: [{ tasks: [a], nextToken: 't' }, secondPage],
      pageParams: [undefined, 't'],
    };

    const next = prependTask(data, task('new'));

    expect(next?.pages[0]?.tasks.map((t) => t.id)).toEqual(['new', 'a']);
    expect(next?.pages[0]?.nextToken).toBe('t');
    expect(next?.pages[0]?.tasks[1]).toBe(a);
    expect(next?.pages[1]).toBe(secondPage);
  });

  it('does nothing when the list is not loaded', () => {
    expect(prependTask(undefined, task('new'))).toBeUndefined();
  });
});
