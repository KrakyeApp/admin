'use client';

import { CalendarDays, Check, ChevronDown, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { usePeriod } from '@/lib/period-context';

/**
 * The academic year and term the screens show. Amber, with a way back, whenever it isn't the
 * current term.
 */
export function PeriodSelector({ className = '' }: { className?: string }) {
  const { years, terms, year, term, isCurrent, ready, error, followsPeriod, setPeriod, backToCurrent, reload } =
    usePeriod();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
    function handleOutside(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!followsPeriod) return null;
  if (error && !year) {
    return (
      <div className={className}>
        <button
          type="button"
          onClick={reload}
          className="h-9 whitespace-nowrap rounded-full bg-red-50 px-3.5 text-xs font-semibold text-red-700 cursor-pointer"
        >
          Terms didn&apos;t load. Try Again
        </button>
      </div>
    );
  }
  if (ready && !year) return null;

  const choose = (yearId: string, termId?: string) => {
    setPeriod(yearId, termId);
    setOpen(false);
  };
  const label = year ? [year.name, term?.name].filter(Boolean).join(' · ') : 'Loading terms…';

  return (
    <div className={className}>
      <div className="flex min-w-0 items-center gap-2">
        <div className="relative min-w-0" ref={containerRef}>
          <button
            type="button"
            disabled={!year}
            aria-label={`Academic year and term: ${label}`}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            title={label}
            className={`flex h-9 max-w-full items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition cursor-pointer disabled:cursor-default disabled:opacity-60 ${
              isCurrent
                ? 'border-transparent bg-[var(--krakye-tint)] text-[var(--krakye-purple)] hover:border-[var(--krakye-purple)]/30'
                : 'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200'
            }`}
          >
            <CalendarDays className="h-4 w-4 shrink-0" strokeWidth={1.8} />
            <span className="truncate">{label}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
          </button>

          {open ? (
            <div className="absolute left-0 z-50 mt-2 max-h-[min(24rem,70vh)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border border-[var(--krakye-border)] bg-[var(--krakye-surface)] p-2 shadow-xl">
              {years.map((item) => {
                const itemTerms = terms.filter((option) => option.academicYearId === item._id);
                return (
                  <div key={item._id} role="group" aria-label={item.name} className="pb-1.5">
                    <p className="px-3 pb-1 pt-2 text-[11px] font-semibold text-[var(--krakye-muted)]">
                      {item.name}
                      {item.isCurrent ? ' (Current)' : ''}
                    </p>
                    {(itemTerms.length > 0 ? itemTerms : [undefined]).map((option) => {
                      const selected = year?._id === item._id && term?._id === option?._id;
                      return (
                        <button
                          key={option?._id ?? 'no-terms'}
                          ref={selected ? selectedRef : undefined}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => choose(item._id, option?._id)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition cursor-pointer ${
                            selected
                              ? 'bg-[var(--krakye-tint)] font-semibold text-[var(--krakye-purple)]'
                              : 'text-[var(--krakye-text)] hover:bg-[var(--krakye-bg)]'
                          }`}
                        >
                          <span className="min-w-0 truncate">{option?.name ?? 'No terms added'}</span>
                          {selected ? <Check className="h-4 w-4 shrink-0" /> : null}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {year && !isCurrent ? (
          <button
            type="button"
            onClick={() => {
              backToCurrent();
              setOpen(false);
            }}
            aria-label="Back to Current Term"
            title="Back to Current Term"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="md:hidden xl:inline">Back to Current Term</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
