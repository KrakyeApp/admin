/**
 * Loading placeholders shaped like what is coming: cards, list tables, a profile page, or a small
 * tossing Krakye cap for panels and dialogs. The shimmer is in globals.css (.krakye-shimmer).
 */

/** One shimmering block. */
export function Shimmer({ className = '', dark = false }: { className?: string; dark?: boolean }) {
  return <span aria-hidden className={`krakye-shimmer ${dark ? 'krakye-shimmer-dark' : ''} block rounded-md ${className}`} />;
}

/** The Krakye cap tossed over and over (as on the boot screen), with a line under it. */
export function LoadingCap({ label = 'Loading...', className = 'py-16' }: { label?: string; className?: string }) {
  return (
    <div role="status" className={`krakye-loading-in flex flex-col items-center justify-center gap-3 ${className}`}>
      <svg viewBox="0 0 64 48" className="boot-cap h-8 w-11 overflow-visible text-[var(--krakye-purple)]" aria-hidden="true">
        <path d="M32 6 62 18 32 30 2 18Z" fill="currentColor" />
        <path d="M14 23.5v11c0 4 8 7.5 18 7.5s18-3.5 18-7.5v-11L32 31Z" fill="currentColor" />
        <path d="M14 26.5 32 33.5 50 26.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M32 18h17.5c1.5 0 2.5 1 2.5 2.5" fill="none" stroke="#f5a623" strokeWidth="2.6" strokeLinecap="round" />
        <g className="boot-tassel">
          <path d="M52 20.5V31" fill="none" stroke="#f5a623" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M52 30c-2.4 0-4 6-4.6 12h9.2C56 36 54.4 30 52 30Z" fill="#f5a623" />
        </g>
      </svg>
      <span className="boot-shadow -mt-1 h-1 w-10 rounded-full bg-[var(--krakye-purple)]/15" aria-hidden="true" />
      <span className="text-xs font-semibold text-[var(--krakye-muted)]">{label}</span>
    </div>
  );
}

/** Cards in a grid, as on the Students, Teachers, Parents, Classes and Admissions pages. */
export function CardGridSkeleton({
  count = 8,
  label = 'Loading...',
  className = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
}: {
  count?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div role="status" aria-label={label} className={`krakye-loading-in ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-2xl border border-[var(--krakye-border)]/70 bg-white p-4">
          <div className="flex items-center gap-3">
            <Shimmer className="h-11 w-11 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Shimmer className="h-3.5 w-3/4" />
              <Shimmer className="h-2.5 w-1/2" />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Shimmer className="h-5 w-16 rounded-full" />
            <Shimmer className="h-5 w-20 rounded-full" />
          </div>
          <Shimmer className="mt-4 h-8 w-full rounded-full" />
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

const WIDTHS = ['w-2/3', 'w-1/2', 'w-3/4', 'w-2/5', 'w-3/5'];

/** A list table: the header, then rows with the numbered badge, a name and the other columns. */
export function TableSkeleton({
  rows = 6,
  columns = 5,
  label = 'Loading...',
  avatar = true,
}: {
  rows?: number;
  columns?: number;
  label?: string;
  /** The first column after # is a person or item with a picture. */
  avatar?: boolean;
}) {
  const rest = Math.max(columns - 1, 1);
  return (
    <div role="status" aria-label={label} className="krakye-loading-in overflow-hidden rounded-2xl border border-gray-200/70">
      <div className="flex items-center gap-4 bg-gray-50/90 px-4 py-3">
        <Shimmer className="h-2.5 w-4" />
        <Shimmer className="h-2.5 w-28" />
        {Array.from({ length: rest }, (_, i) => (
          <Shimmer key={i} className="h-2.5 flex-1" />
        ))}
      </div>
      <div className="divide-y divide-gray-100 bg-white">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex items-center gap-4 px-4 py-3">
            <Shimmer className="h-6 w-6 shrink-0 rounded-full" />
            <div className="flex w-28 shrink-0 items-center gap-2.5 sm:w-48">
              {avatar ? <Shimmer className="h-8 w-8 shrink-0 rounded-full" /> : null}
              <Shimmer className={`h-3 ${WIDTHS[row % WIDTHS.length]}`} />
            </div>
            {Array.from({ length: rest }, (_, col) => (
              <div key={col} className="flex-1">
                <Shimmer className={`h-2.5 ${WIDTHS[(row + col + 1) % WIDTHS.length]}`} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Grid or table, for pages with a grid/list switch. */
export function ListSkeleton({
  view,
  label,
  count,
  columns,
}: {
  view: 'grid' | 'list';
  label?: string;
  count?: number;
  columns?: number;
}) {
  return view === 'grid' ? (
    <CardGridSkeleton label={label} count={count} />
  ) : (
    <TableSkeleton label={label} rows={count} columns={columns} />
  );
}

/** A profile or detail page: the purple banner, KPI tiles, tabs and the first panel. */
export function DetailPageSkeleton({ label = 'Loading...', tiles = 4 }: { label?: string; tiles?: number }) {
  return (
    <div role="status" aria-label={label} className="krakye-loading-in space-y-6">
      <div className="rounded-3xl bg-[var(--krakye-purple-deep)] p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-5">
          <Shimmer dark className="h-20 w-20 shrink-0 rounded-full" />
          <div className="flex-1 space-y-3">
            <Shimmer dark className="h-4 w-24 rounded-full" />
            <Shimmer dark className="h-7 w-2/3 max-w-sm" />
            <Shimmer dark className="h-3 w-1/2 max-w-xs" />
          </div>
        </div>
      </div>
      {tiles > 0 ? (
        <div className={`grid grid-cols-2 gap-4 ${tiles >= 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
          {Array.from({ length: tiles }, (_, i) => (
            <div key={i} className="rounded-2xl border border-[var(--krakye-border)]/70 bg-white p-4">
              <div className="flex items-center justify-between">
                <Shimmer className="h-2.5 w-20" />
                <Shimmer className="h-8 w-8 rounded-xl" />
              </div>
              <Shimmer className="mt-3 h-6 w-16" />
              <Shimmer className="mt-2 h-2.5 w-28" />
            </div>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2 border-b border-[var(--krakye-border)] pb-3">
        {['w-20', 'w-28', 'w-24', 'w-20', 'w-24'].map((width, i) => (
          <Shimmer key={i} className={`h-8 rounded-full ${width}`} />
        ))}
      </div>
      <div className="space-y-3 rounded-2xl border border-[var(--krakye-border)] bg-white p-6">
        <Shimmer className="h-4 w-40" />
        <Shimmer className="h-3 w-full" />
        <Shimmer className="h-3 w-5/6" />
        <Shimmer className="h-3 w-2/3" />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
