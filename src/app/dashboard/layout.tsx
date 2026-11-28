import type { ReactNode } from 'react';
import { AdminShell } from '@/components/admin-shell';
import { AdminProvider } from '@/lib/admin-context';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <AdminProvider>
      <AdminShell>{children}</AdminShell>
    </AdminProvider>
  );
}
