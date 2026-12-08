import type { HealthStatus } from './healthMachine';
import { useApiHealth } from './useApiHealth';

const VIEW: Record<HealthStatus, { dot: string; label: string }> = {
  pending: { dot: 'bg-amber-400', label: 'Checking API' },
  ok: { dot: 'bg-emerald-500', label: 'API online' },
  bad: { dot: 'bg-red-500', label: 'API down' },
};

export function ApiHealthMonitor() {
  const status = useApiHealth();
  return <HealthBadge status={status} />;
}

export function HealthBadge({ status }: { status: HealthStatus }) {
  const { dot, label } = VIEW[status];
  return (
    <div
      role="status"
      data-status={status}
      className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm font-medium shadow-sm"
    >
      <span className={`size-2.5 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </div>
  );
}
