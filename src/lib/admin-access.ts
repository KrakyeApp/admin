import type { MemberAccess } from '@/lib/api-client';

/** Modules each admin route belongs to, for staff whose role gives only some modules. */
export const PANEL_PAGE_MODULES: Record<string, string> = {
  '/dashboard/people': 'directory',
  '/dashboard/academics-setup': 'directory',
  '/dashboard/admissions': 'admissions',
  '/dashboard/attendance': 'attendance',
  '/dashboard/fees': 'fees',
  '/dashboard/assessment': 'academics',
  '/dashboard/exams': 'academics',
  '/dashboard/messaging': 'messaging',
  '/dashboard/news': 'messaging',
  '/dashboard/timetable': 'timetable',
  '/dashboard/library': 'library',
  '/dashboard/clubs': 'clubs',
  '/dashboard/hostels': 'hostels',
  '/dashboard/leaves': 'leaves',
  '/dashboard/hr': 'hr',
  '/dashboard/documents': 'documents',
  '/dashboard/shop': 'shop',
  '/dashboard/support': 'support',
};

/** Why someone can't use the admin panel, or null if they can. */
export function adminAccessProblem(access: MemberAccess | undefined, role: string): string | null {
  const panel = access?.adminPanel ?? (role === 'school_admin' ? 'full' : 'none');
  if (panel === 'full' || panel === 'limited') return null;
  if (panel === 'paused') {
    return `Your ${access?.role?.name ?? 'staff'} access is paused because your school's plan doesn't include Users & Roles. Ask your school administrator.`;
  }
  return 'This portal is for school administrators and staff with a role. Please use the Teacher or Parent app.';
}

export function moduleAccessFor(
  access: MemberAccess | undefined,
  moduleKey: string,
): 'edit' | 'view' | null {
  if (!access || access.adminPanel === 'full') return 'edit';
  return access.modules.find((grant) => grant.module === moduleKey)?.access ?? null;
}
