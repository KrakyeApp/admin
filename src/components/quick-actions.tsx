'use client';

import {
  Banknote,
  CirclePlay,
  ClipboardCheck,
  GraduationCap,
  Megaphone,
  UserPlus,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PromotionModal } from '@/components/admissions/promotion-modal';
import { KrakyeAiIcon } from '@/components/krakye-ai-icon';
import { useAdmin } from '@/lib/admin-context';

interface QuickAction {
  label: string;
  description: string;
  icon: LucideIcon;
  /** Shown when the school has this module and the member may use it. */
  module?: string;
  adminOnly?: boolean;
  href?: string;
  /** Opens a dialog here instead of going to a page. */
  opens?: 'promotion';
}

const ACTIONS: QuickAction[] = [
  {
    label: 'Enroll Student',
    description: 'Place a pupil in a class',
    icon: UserPlus,
    module: 'admissions',
    href: '/dashboard/admissions?action=enroll',
  },
  {
    label: 'Record Payment',
    description: 'Fees paid by a parent',
    icon: Banknote,
    module: 'fees',
    href: '/dashboard/fees',
  },
  {
    label: 'Release Results',
    description: 'Review and release to parents',
    icon: ClipboardCheck,
    module: 'academics',
    href: '/dashboard/assessment',
  },
  {
    label: 'Promote Pupils',
    description: 'Move pupils to the next year',
    icon: GraduationCap,
    module: 'admissions',
    adminOnly: true,
    opens: 'promotion',
  },
  {
    label: 'Post News',
    description: 'Announce to parents and staff',
    icon: Megaphone,
    module: 'messaging',
    href: '/dashboard/news',
  },
  {
    label: 'How To',
    description: 'Video guides',
    icon: CirclePlay,
    href: '/dashboard/how-to',
  },
];

/**
 * A floating button, bottom right on every page, that opens a menu of shortcuts to everyday tasks.
 * Add a shortcut to ACTIONS above.
 */
export function QuickActions() {
  const { bootstrap } = useAdmin();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [promotionOpen, setPromotionOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Close the menu on a click outside it, on Escape, and when the page changes.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }

  if (!bootstrap) return null;

  const enabled = new Set(bootstrap.school.enabledModules);
  const isAdmin = bootstrap.user.role === 'school_admin';
  const granted = new Set((bootstrap.access?.modules ?? []).map((grant) => grant.module));
  const actions = ACTIONS.filter((action) => {
    if (action.module && !enabled.has(action.module)) return false;
    if (isAdmin) return true;
    if (action.adminOnly) return false;
    return !action.module || granted.has(action.module);
  });
  if (actions.length === 0) return null;

  const item =
    'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-[var(--krakye-tint)] cursor-pointer';
  const body = (action: QuickAction) => (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--krakye-tint)] text-[var(--krakye-purple)] transition group-hover:bg-[var(--krakye-purple)] group-hover:text-white">
        <action.icon className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-bold text-[var(--krakye-text)]">{action.label}</span>
        <span className="block truncate text-[11px] text-[var(--krakye-muted)]">{action.description}</span>
      </span>
    </>
  );

  return (
    <>
      <div ref={rootRef} className="fixed bottom-24 right-4 z-40 flex flex-col items-end gap-3 md:bottom-5 md:right-5">
        {menuOpen ? (
          <div
            id="quick-actions-menu"
            role="menu"
            aria-label="Quick actions"
            className="w-72 max-h-[70vh] overflow-y-auto rounded-2xl border border-[var(--krakye-border)] bg-white p-2 shadow-xl"
          >
            <AiTeaser />
            <p className="px-3 pb-1 pt-3 text-[11px] font-semibold text-[var(--krakye-muted)]">Quick Actions</p>
            {actions.map((action) =>
              action.opens === 'promotion' ? (
                <button
                  key={action.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setPromotionOpen(true);
                  }}
                  className={item}
                >
                  {body(action)}
                </button>
              ) : (
                <Link
                  key={action.label}
                  role="menuitem"
                  href={action.href ?? '/dashboard'}
                  onClick={() => setMenuOpen(false)}
                  className={item}
                >
                  {body(action)}
                </Link>
              ),
            )}
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="quick-actions-menu"
          aria-label={menuOpen ? 'Close quick actions' : 'Quick actions'}
          title="Quick Actions"
          className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--krakye-purple)] text-white shadow-lg transition hover:bg-[var(--krakye-purple-deep)] hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--krakye-purple)] cursor-pointer"
        >
          {menuOpen ? <X className="h-6 w-6" /> : <Zap className="h-6 w-6" />}
        </button>
      </div>
      <PromotionModal open={promotionOpen} onClose={() => setPromotionOpen(false)} />
    </>
  );
}

/**
 * Krakye AI, coming soon on the Pro plan: ask it for a report or information, or have it
 * do tasks such as promoting pupils for you. Shown in the menu so schools know it is on the way.
 */
function AiTeaser() {
  return (
    <div
      aria-disabled="true"
      className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[var(--krakye-purple)] via-fuchsia-500 to-sky-400 p-[1.5px]"
    >
      <div className="flex items-start gap-3 rounded-[10px] bg-gradient-to-br from-[var(--krakye-purple-deep)] via-[var(--krakye-purple)] to-fuchsia-600 px-3 py-3 text-white">
        <KrakyeAiIcon className="h-9 w-9 shrink-0 drop-shadow-sm" />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold">Krakye AI</span>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">Pro</span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[var(--krakye-purple)]">
              Coming Soon
            </span>
          </span>
          <span className="mt-1 block text-[11px] leading-snug text-white/85">
            Ask for a report or any information, or have it do the work for you, like promoting pupils.
          </span>
        </span>
      </div>
    </div>
  );
}
