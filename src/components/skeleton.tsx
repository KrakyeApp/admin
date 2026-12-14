/** A soft grey placeholder shown where a value or row will appear once it has loaded. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-md bg-[var(--krakye-border)]/70 ${className}`} />;
}
