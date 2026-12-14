import Link from 'next/link';
import type { ReactNode } from 'react';
import { Skeleton } from './skeleton';

type KpiAccent = 'purple' | 'amber' | 'green' | 'blue' | 'rose';

const ACCENT_BACKGROUNDS: Record<KpiAccent, string> = {
  purple: 'rgba(124, 58, 237, 0.04)',
  amber: '#fffdf6',
  green: '#f8fdf9',
  blue: '#f8fbff',
  rose: '#fffafb',
};

interface KpiCardProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  accent?: KpiAccent;
  description?: ReactNode;
  href?: string;
  className?: string;
  valueClassName?: string;
  /** Still waiting for the value: shows placeholders instead of a number that may be wrong. */
  loading?: boolean;
}

export function KpiCard({
  label,
  value,
  icon,
  accent = 'purple',
  description,
  href,
  className = '',
  valueClassName = '',
  loading = false,
}: KpiCardProps) {
  const classes = `min-w-[130px] min-h-[154px] flex flex-1 flex-col items-start justify-between gap-2 rounded-3xl border-0 p-5 shadow-[0_1px_2px_rgba(124,58,237,0.06)] ${className}`;
  const content = (
    <>
      <div className="flex h-7 items-center text-[var(--krakye-text)] [&>svg]:h-[22px] [&>svg]:w-[22px]">
        {icon}
      </div>
      <div className="w-full">
        <p className="text-[11px] font-medium uppercase tracking-[0.5px] text-[var(--krakye-muted)]">
          {label}
        </p>
        {loading ? (
          <>
            <Skeleton className="mt-2 h-7 w-20" />
            {description ? <Skeleton className="mt-2.5 h-3 w-32" /> : null}
          </>
        ) : (
          <p
            className={`mt-1 break-words text-[28px] font-bold leading-tight tracking-[-0.5px] text-[var(--krakye-text)] tabular-nums ${valueClassName}`}
          >
            {value}
          </p>
        )}
        {description && !loading ? (
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--krakye-muted)]">
            {description}
          </p>
        ) : null}
      </div>
    </>
  );

  return href ? (
    <Link
      href={href}
      className={`${classes} transition hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(124,58,237,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--krakye-purple)]/50`}
      style={{ backgroundColor: ACCENT_BACKGROUNDS[accent] }}
    >
      {content}
    </Link>
  ) : (
    <div
      className={classes}
      style={{ backgroundColor: ACCENT_BACKGROUNDS[accent] }}
    >
      {content}
    </div>
  );
}
