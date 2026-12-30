'use client';

import { X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  /** While true, the modal can't be closed (a save is running). */
  busy?: boolean;
  /** Makes the modal a form: Enter submits, and the footer's submit button sends it. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /** Buttons at the bottom, usually Cancel and the action. */
  footer?: ReactNode;
  /** Something on the footer's left, such as a count. */
  footerNote?: ReactNode;
  size?: 'md' | 'lg' | 'xl' | '2xl';
  /** Title on a purple banner with the Krakye pattern, for bigger flows such as imports. */
  banner?: boolean;
  children: ReactNode;
}

const WIDTHS = { md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', '2xl': 'max-w-6xl' };

/** Open modals, newest last: Escape closes only the one on top when modals are stacked. */
const openStack: symbol[] = [];

/** The admin's modal: dimmed backdrop, rounded card, title row with a close button, optional footer. */
export function Modal({ open, onClose, title, subtitle, icon: Icon, busy, onSubmit, footer, footerNote, size = 'md', banner = false, children }: ModalProps) {
  const token = useRef(Symbol('modal'));
  useEffect(() => {
    if (!open) return;
    const own = token.current;
    openStack.push(own);
    return () => {
      const index = openStack.lastIndexOf(own);
      if (index >= 0) openStack.splice(index, 1);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy && openStack.at(-1) === token.current) onClose();
    };
    window.addEventListener('keydown', onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = before;
    };
  }, [open, busy, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const titleId = `modal-${title.replace(/\W+/g, '-').toLowerCase()}`;
  const card = `flex max-h-[88vh] w-full ${WIDTHS[size]} flex-col rounded-3xl border border-purple-100 bg-[var(--krakye-surface)] shadow-xl ${
    banner ? 'overflow-hidden' : 'p-6'
  }`;
  const bannerHeader = (
    <div className="krakye-modal-banner relative flex items-start justify-between gap-3 bg-gradient-to-br from-[var(--krakye-purple)] to-[var(--krakye-purple-deep)] px-6 py-5 text-white">
      <div className="flex items-center gap-3">
        {Icon ? (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <Icon className="h-5 w-5 text-white" />
          </span>
        ) : null}
        <div>
          <h2 id={titleId} className="text-lg font-bold text-white">{title}</h2>
          {subtitle ? <p className="text-xs text-white/80">{subtitle}</p> : null}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        disabled={busy}
        aria-label="Close"
        className="rounded-full p-1.5 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer disabled:cursor-wait"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
  const content = banner ? (
    <>
      {bannerHeader}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5">{children}</div>
      {footer || footerNote ? (
        <div className="flex items-center justify-between gap-2 px-6 pb-6 pt-4">
          <div className="text-[11px] text-[var(--krakye-muted)]">{footerNote}</div>
          <div className="flex items-center gap-2">{footer}</div>
        </div>
      ) : (
        <div className="pb-6" />
      )}
    </>
  ) : (
    <>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          {Icon ? <Icon className="h-5 w-5 shrink-0 text-[var(--krakye-purple)]" /> : null}
          <div>
            <h2 id={titleId} className="text-base font-bold text-[var(--krakye-text)]">{title}</h2>
            {subtitle ? <p className="text-xs text-[var(--krakye-muted)]">{subtitle}</p> : null}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
          className="rounded-full p-1.5 text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer disabled:cursor-wait"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">{children}</div>
      {footer || footerNote ? (
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="text-[11px] text-[var(--krakye-muted)]">{footerNote}</div>
          <div className="flex items-center gap-2">{footer}</div>
        </div>
      ) : null}
    </>
  );

  // Drawn at the top of the page, so a modal opened from inside a header or card (which may sit
  // in a lower layer) is never covered by the rest of the page.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      {onSubmit ? (
        <form onSubmit={onSubmit} role="dialog" aria-modal="true" aria-labelledby={titleId} className={card}>
          {content}
        </form>
      ) : (
        <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={card}>
          {content}
        </div>
      )}
    </div>,
    document.body,
  );
}

/** The footer's Cancel button. */
export function ModalCancel({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
    >
      Cancel
    </button>
  );
}

/** The footer's main button. It submits the modal's form unless given an onClick. */
export function ModalAction({ children, disabled, onClick }: { children: ReactNode; disabled?: boolean; onClick?: () => void }) {
  return (
    <button
      type={onClick ? 'button' : 'submit'}
      onClick={onClick}
      disabled={disabled}
      className="rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
    >
      {children}
    </button>
  );
}

/** A labelled row of pill buttons for choosing one option, e.g. a relationship. */
export function ChoiceChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-[var(--krakye-text)]">{label}</p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((option) => {
          const on = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(option.value)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                on
                  ? 'border-[var(--krakye-purple)] bg-[var(--krakye-purple)] text-white'
                  : 'border-[var(--krakye-border)] bg-white text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/50'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
