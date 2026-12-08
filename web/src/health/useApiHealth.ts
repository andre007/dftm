import { useEffect, useReducer } from 'react';
import { checkHealth } from '../api/health';
import { nextHealth, type HealthStatus } from './healthMachine';

export const POLL_INTERVAL_MS = 3000;
export const POLL_TIMEOUT_MS = 1000;

const defaultCheck = () => checkHealth(POLL_TIMEOUT_MS);

/**
 * Polls the API health. The next check is scheduled only after the previous one settles,
 * so a slow answer never overlaps the next request.
 */
export function useApiHealth(
  check: () => Promise<boolean> = defaultCheck,
  intervalMs = POLL_INTERVAL_MS,
): HealthStatus {
  const [status, dispatch] = useReducer(nextHealth, 'pending');

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      const healthy = await check();
      if (stopped) return;
      dispatch(healthy ? 'success' : 'failure');
      timer = setTimeout(() => void tick(), intervalMs);
    };
    void tick();

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [check, intervalMs]);

  return status;
}
