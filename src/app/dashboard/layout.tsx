import type { ReactNode } from 'react';
import { AdminShell } from '@/components/admin-shell';
import { AdminProvider } from '@/lib/admin-context';
import { PeriodProvider } from '@/lib/period-context';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <AdminProvider>
      <PeriodProvider>
        <AdminShell>{children}</AdminShell>
      </PeriodProvider>
    </AdminProvider>
  );
}
