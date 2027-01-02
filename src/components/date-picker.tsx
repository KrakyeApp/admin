'use client';

import { StyledSelect } from '@/components/styled-select';

import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

interface DatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  /** Earlier days can't be picked. */
  minDate?: string;
  maxDate?: string;
  allowClear?: boolean;
  /** Text shown on the trigger instead of the formatted date, e.g. "Today". */
  label?: string;
  /** A small pill trigger for toolbars, instead of the full-width form field. */
  compact?: boolean;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
  };
}

function toYmd(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function getTodayYmd(): string {
  const now = new Date();
  return toYmd(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatDisplay(ymd: string): string {
  const parsed = parseYmd(ymd);
  if (!parsed) return '';
  const date = new Date(parsed.year, parsed.month, parsed.day);
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = 'Select date',
  required = false,
  className = '',
  minDate,
  maxDate,
  label,
  compact = false,
  allowClear = false,
}: DatePickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  /**
   * The calendar is placed on the screen, not inside the field, so a modal or table that scrolls
   * can't clip it (clicks on a clipped part would land behind it and close it). It opens below
   * the field, or above when there isn't room.
   */
  const [placement, setPlacement] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });
  const selectedYearRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [yearPickerOpen, setYearPickerOpen] = useState(false);

  const today = useMemo(() => {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
      ymd: getTodayYmd(),
    };
  }, []);

  const parsedValue = parseYmd(value);
  const parsedMaxDate = useMemo(() => parseYmd(maxDate ?? ''), [maxDate]);
  const maxDateYmd = parsedMaxDate ? toYmd(parsedMaxDate.year, parsedMaxDate.month, parsedMaxDate.day) : null;
  const effectiveValue = parsedValue && (!maxDateYmd || value <= maxDateYmd) ? parsedValue : null;
  const initialViewDate = effectiveValue ?? parsedMaxDate ?? today;
  const [viewYear, setViewYear] = useState(initialViewDate.year);
  const [viewMonth, setViewMonth] = useState(initialViewDate.month);

  useEffect(() => {
    if (open) {
      const p = parseYmd(value);
      const viewDate = p && (!maxDateYmd || value <= maxDateYmd)
        ? p
        : parsedMaxDate ?? today;
      requestAnimationFrame(() => {
        setViewYear(viewDate.year);
        setViewMonth(viewDate.month);
      });
    }
  }, [open, value, maxDateYmd, parsedMaxDate, today]);

  useEffect(() => {
    if (yearPickerOpen) {
      selectedYearRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [yearPickerOpen]);

  useEffect(() => {
    if (!open) return;
    // The month list is drawn at the top of the page (outside this field), so clicks and scrolls
    // in it belong to the calendar too.
    const inMonthList = (target: EventTarget | null) =>
      target instanceof Element
      && Boolean(target.closest('[role="listbox"], [data-radix-popper-content-wrapper]'));
    function handleOutside(e: MouseEvent) {
      if (inMonthList(e.target)) return;
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    function handleScrollOrResize(e: Event) {
      // Scrolling the year list inside the calendar must not close it.
      if (e.target instanceof Node && panelRef.current?.contains(e.target)) return;
      if (inMonthList(e.target)) return;
      // The calendar is fixed to the screen, so it would drift from the field: close instead.
      setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open]);

  const calendarDays = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; ymd: string | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ day: null, ymd: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, ymd: toYmd(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const yearOptions = useMemo(() => {
    const minYear = maxDateYmd
      ? Math.min(1900, viewYear)
      : Math.min(today.year - 10, viewYear);
    const maxYear = parsedMaxDate
      ? parsedMaxDate.year
      : Math.max(today.year + 10, viewYear);
    const list: number[] = [];
    for (let y = minYear; y <= maxYear; y++) list.push(y);
    return list;
  }, [maxDateYmd, parsedMaxDate, today.year, viewYear]);

  const canGoNext = !parsedMaxDate
    || viewYear < parsedMaxDate.year
    || (viewYear === parsedMaxDate.year && viewMonth < parsedMaxDate.month);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (!canGoNext) return;
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Native hidden input for required form validation */}
      {required && (
        <input
          type="text"
          tabIndex={-1}
          required
          value={value}
          onChange={() => {}}
          aria-hidden="true"
          className="sr-only pointer-events-none"
        />
      )}

      <button
        id={id}
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (!open) {
            setYearPickerOpen(false);
            if (buttonRef.current) {
              const rect = buttonRef.current.getBoundingClientRect();
              const panelWidth = 288;
              const panelHeight = 380;
              const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8));
              const roomBelow = window.innerHeight - rect.bottom;
              setPlacement(
                roomBelow < panelHeight && rect.top > roomBelow
                  ? { left, bottom: window.innerHeight - rect.top + 8 }
                  : { left, top: rect.bottom + 8 },
              );
            }
          }
          setOpen((prev) => !prev);
        }}
        className={`${compact ? 'inline-flex rounded-full px-2.5 py-1' : 'w-full rounded-xl px-3 py-2.5'} flex items-center justify-between gap-2 text-xs border transition cursor-pointer ${
          open
            ? 'border-[var(--krakye-purple)] bg-white ring-2 ring-[var(--krakye-purple)]/20'
            : 'border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 hover:bg-white'
        }`}
      >
        <span className={value ? 'text-[var(--krakye-text)] font-medium truncate' : 'text-[var(--krakye-muted)] truncate'}>
          {label ?? (value ? formatDisplay(value) : placeholder)}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {allowClear && value && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange('');
                  setOpen(false);
                }
              }}
              className="p-0.5 rounded-full text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] hover:bg-gray-200/70 transition cursor-pointer"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <Calendar className="w-3.5 h-3.5 text-[var(--krakye-purple)]" />
        </span>
      </button>

      {open && (
        <div
          ref={panelRef}
          style={placement}
          className="fixed z-[70] w-72 rounded-2xl bg-white p-3.5 shadow-xl border border-purple-100 animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Header: Month / Year + Nav */}
          <div className="flex items-center justify-between gap-1.5 mb-3">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-lg text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1">
              <StyledSelect
                value={viewMonth}
                onChange={(e) => {
                  setViewMonth(Number(e.target.value));
                  setYearPickerOpen(false);
                }}
                className="text-xs font-bold text-[var(--krakye-text)] bg-transparent hover:bg-[var(--krakye-tint)]/60 rounded-lg px-1.5 py-1 focus:outline-none cursor-pointer"
              >
                {MONTHS.map((m, idx) => (
                  <option
                    key={m}
                    value={idx}
                    disabled={Boolean(
                      parsedMaxDate && viewYear === parsedMaxDate.year && idx > parsedMaxDate.month,
                    )}
                  >
                    {m}
                  </option>
                ))}
              </StyledSelect>
              <button
                type="button"
                aria-label={`Choose year, ${viewYear}`}
                aria-expanded={yearPickerOpen}
                onClick={() => setYearPickerOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)]/60 rounded-lg px-1.5 py-1 focus:outline-none cursor-pointer"
              >
                {viewYear}
                <ChevronDown className={`w-3 h-3 transition-transform ${yearPickerOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              disabled={!canGoNext}
              className="p-1.5 rounded-lg text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {yearPickerOpen && (
            <div
              aria-label="Choose a year"
              className="absolute left-1/2 top-12 z-20 max-h-56 w-56 -translate-x-1/2 overflow-y-auto rounded-xl border border-[var(--krakye-border)] bg-white p-2 shadow-xl"
            >
              <div className="grid grid-cols-4 gap-1">
                {yearOptions.map((year) => (
                  <button
                    key={year}
                    ref={year === viewYear ? selectedYearRef : undefined}
                    type="button"
                    aria-pressed={year === viewYear}
                    onClick={() => {
                      setViewYear(year);
                      if (parsedMaxDate && year === parsedMaxDate.year && viewMonth > parsedMaxDate.month) {
                        setViewMonth(parsedMaxDate.month);
                      }
                      setYearPickerOpen(false);
                    }}
                    className={`rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
                      year === viewYear
                        ? 'bg-[var(--krakye-purple)] text-white'
                        : 'text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)]'
                    }`}
                  >
                    {year}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="text-center text-[10px] font-semibold text-[var(--krakye-muted)] py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((cell, idx) => {
              if (!cell.day || !cell.ymd) {
                return <div key={`empty-${idx}`} />;
              }
              const isSelected = cell.ymd === value;
              const isToday = cell.ymd === today.ymd;
              const isOutOfRange = Boolean(
                (maxDateYmd && cell.ymd > maxDateYmd) || (minDate && cell.ymd < minDate),
              );

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  disabled={isOutOfRange}
                  onClick={() => {
                    onChange(cell.ymd!);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center justify-center ${
                    isOutOfRange
                      ? 'text-gray-300 cursor-not-allowed'
                      : isSelected
                      ? 'bg-[var(--krakye-purple)] text-white shadow-xs'
                      : isToday
                        ? 'bg-[var(--krakye-tint)] text-[var(--krakye-purple)] ring-1 ring-[var(--krakye-purple)]/30'
                        : 'text-[var(--krakye-text)] hover:bg-[var(--krakye-tint)]/70'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Footer: Today shortcut */}
          <div className="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onChange(today.ymd);
                setOpen(false);
              }}
              disabled={Boolean((maxDateYmd && today.ymd > maxDateYmd) || (minDate && today.ymd < minDate))}
              className="text-[11px] font-semibold text-[var(--krakye-purple)] hover:underline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Today
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="text-[11px] font-medium text-[var(--krakye-muted)] hover:text-red-500 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
