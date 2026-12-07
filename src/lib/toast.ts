/**
 * Toasts: short messages at the top right after something succeeds or fails. Call
 * `toast.success('Saved.')` or `toast.error(message)` from anywhere; <Toaster /> in the root
 * layout shows them.
 */

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

type Listener = () => void;

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();

/** How long each kind stays: errors longer, so there's time to read them. */
const DURATION: Record<ToastKind, number> = { success: 4000, info: 7000, error: 7000 };
/** At most this many at once; the oldest goes first. */
const MAX_VISIBLE = 4;

function emit() {
  for (const listener of listeners) listener();
}

function schedule(id: number, ms: number) {
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => dismissToast(id), ms));
}

function show(kind: ToastKind, message: string): number {
  // The same message twice in a row (a double click) shows once, with its timer restarted.
  const same = items.find((item) => item.kind === kind && item.message === message);
  if (same) {
    schedule(same.id, DURATION[kind]);
    return same.id;
  }
  const id = nextId++;
  items = [...items, { id, kind, message }].slice(-MAX_VISIBLE);
  schedule(id, DURATION[kind]);
  emit();
  return id;
}

export function dismissToast(id: number) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  items = items.filter((item) => item.id !== id);
  emit();
}

/** Holds a toast while the pointer is over it; it leaves a moment after. */
export function pauseToast(id: number) {
  clearTimeout(timers.get(id));
}
export function resumeToast(id: number) {
  if (items.some((item) => item.id === id)) schedule(id, 2500);
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getToasts(): ToastItem[] {
  return items;
}

const EMPTY: ToastItem[] = [];
export function getServerToasts(): ToastItem[] {
  return EMPTY;
}

export const toast = {
  success: (message: string) => show('success', message),
  error: (message: string) => show('error', message),
  info: (message: string) => show('info', message),
};
