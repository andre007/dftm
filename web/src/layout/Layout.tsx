import type { ReactNode } from 'react';
import { ApiHealthMonitor } from '../health/ApiHealthMonitor';

// The health monitor lives in the layout, not in a page: with a router, `children` would be
// the <Outlet />, and the monitor would stay on every page.
export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 px-4 py-3 backdrop-blur">
        <ApiHealthMonitor />
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-10">{children}</main>
    </div>
  );
}
