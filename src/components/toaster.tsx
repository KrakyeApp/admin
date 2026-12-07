'use client';

import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import {
  dismissToast,
  getServerToasts,
  getToasts,
  pauseToast,
  resumeToast,
  subscribeToasts,
  type ToastKind,
} from '@/lib/toast';

const LOOK: Record<ToastKind, { icon: typeof Info; iconClass: string; bar: string }> = {
  success: { icon: CheckCircle2, iconClass: 'text-emerald-600', bar: 'bg-emerald-500' },
  error: { icon: XCircle, iconClass: 'text-red-600', bar: 'bg-red-500' },
  info: { icon: Info, iconClass: 'text-[var(--krakye-purple)]', bar: 'bg-[var(--krakye-purple)]' },
};

/** Shows toasts at the top right. Mounted once, in the root layout. */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getServerToasts);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-4 right-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2"
    >
      {toasts.map((item) => {
        const look = LOOK[item.kind];
        const Icon = look.icon;
        return (
          <div
            key={item.id}
            role={item.kind === 'error' ? 'alert' : 'status'}
            onMouseEnter={() => pauseToast(item.id)}
            onMouseLeave={() => resumeToast(item.id)}
            className="toast-in pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl border border-[var(--krakye-border)] bg-white py-3 pl-4 pr-3 shadow-lg shadow-black/5"
          >
            <span className={`absolute inset-y-0 left-0 w-1 ${look.bar}`} aria-hidden="true" />
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${look.iconClass}`} />
            <p className="flex-1 text-sm leading-snug text-[var(--krakye-text)]">{item.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss"
              className="-mr-1 rounded-full p-1 text-[var(--krakye-muted)] transition hover:bg-[var(--krakye-bg)] hover:text-[var(--krakye-text)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
