import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react';
import { useApiHealth } from './useApiHealth';

const INTERVAL = 3000;

// Each call to `check` answers with the next result in the list.
const checks = (...results: boolean[]) => {
  const check = jest.fn(() => Promise.resolve(results.shift() ?? true));
  return check;
};

// Lets the pending check settle, then moves to the next poll.
const nextPoll = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(INTERVAL);
  });

describe('useApiHealth', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('starts pending, then follows the checks: ok, one failure yellow, two red, success green', async () => {
    const check = checks(true, false, false, false, true);
    const { result } = renderHook(() => useApiHealth(check, INTERVAL));
    expect(result.current).toBe('pending');

    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    expect(result.current).toBe('ok');

    await nextPoll();
    expect(result.current).toBe('pending');
    await nextPoll();
    expect(result.current).toBe('bad');
    await nextPoll();
    expect(result.current).toBe('bad');
    await nextPoll();
    expect(result.current).toBe('ok');
  });

  it('waits for a check to finish before scheduling the next one', async () => {
    let finish: (healthy: boolean) => void = () => undefined;
    const check = jest.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    renderHook(() => useApiHealth(check, INTERVAL));

    await act(async () => {
      await jest.advanceTimersByTimeAsync(INTERVAL * 3);
    });
    expect(check).toHaveBeenCalledTimes(1);

    await act(async () => {
      finish(true);
      await jest.advanceTimersByTimeAsync(INTERVAL);
    });
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('stops polling on unmount', async () => {
    const check = checks();
    const { unmount } = renderHook(() => useApiHealth(check, INTERVAL));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    unmount();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(INTERVAL * 5);
    });
    expect(check).toHaveBeenCalledTimes(1);
  });
});
