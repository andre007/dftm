export type HealthStatus = 'pending' | 'ok' | 'bad';
export type HealthEvent = 'success' | 'failure';

// Any success is green. A failure steps down one level: green -> yellow -> red.
export function nextHealth(status: HealthStatus, event: HealthEvent): HealthStatus {
  if (event === 'success') return 'ok';
  return status === 'ok' ? 'pending' : 'bad';
}
