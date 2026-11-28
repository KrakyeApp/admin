'use client';

import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

interface DatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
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
}: DatePickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);

  const today = useMemo(() => {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
      ymd: toYmd(now.getFullYear(), now.getMonth(), now.getDate()),
    };
  }, []);

  const parsedValue = parseYmd(value);
  const [viewYear, setViewYear] = useState(parsedValue?.year ?? today.year);
  const [viewMonth, setViewMonth] = useState(parsedValue?.month ?? today.month);

  useEffect(() => {
    if (open) {
      const p = parseYmd(value);
      requestAnimationFrame(() => {
        setViewYear(p?.year ?? today.year);
        setViewMonth(p?.month ?? today.month);
      });
    }
  }, [open, value, today.year, today.month]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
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
    const base = today.year;
    const list: number[] = [];
    for (let y = base - 10; y <= base + 10; y++) list.push(y);
    return list;
  }, [today.year]);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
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
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs rounded-xl border transition cursor-pointer ${
          open
            ? 'border-[var(--krakye-purple)] bg-white ring-2 ring-[var(--krakye-purple)]/20'
            : 'border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 hover:bg-white'
        }`}
      >
        <span className={value ? 'text-[var(--krakye-text)] font-medium' : 'text-[var(--krakye-muted)]'}>
          {value ? formatDisplay(value) : placeholder}
        </span>
        <Calendar className="w-3.5 h-3.5 text-[var(--krakye-purple)] shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 z-50 mt-2 w-72 rounded-2xl bg-white p-3.5 shadow-xl border border-purple-100 animate-in fade-in zoom-in-95 duration-150">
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
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="text-xs font-bold text-[var(--krakye-text)] bg-transparent hover:bg-[var(--krakye-tint)]/60 rounded-lg px-1.5 py-1 focus:outline-none cursor-pointer"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="text-xs font-bold text-[var(--krakye-text)] bg-transparent hover:bg-[var(--krakye-tint)]/60 rounded-lg px-1.5 py-1 focus:outline-none cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-lg text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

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

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  onClick={() => {
                    onChange(cell.ymd!);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center justify-center ${
                    isSelected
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
              className="text-[11px] font-semibold text-[var(--krakye-purple)] hover:underline cursor-pointer"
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
