import { describe, expect, it } from '@jest/globals';
import { nextHealth } from './healthMachine';

describe('nextHealth', () => {
  it.each([
    ['pending', 'ok'],
    ['ok', 'ok'],
    ['bad', 'ok'],
  ] as const)('success from %s goes to ok', (from, to) => {
    expect(nextHealth(from, 'success')).toBe(to);
  });

  it.each([
    ['ok', 'pending'],
    ['pending', 'bad'],
    ['bad', 'bad'],
  ] as const)('failure from %s goes to %s', (from, to) => {
    expect(nextHealth(from, 'failure')).toBe(to);
  });
});
