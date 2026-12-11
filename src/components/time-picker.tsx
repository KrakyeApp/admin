'use client';

import { StyledSelect } from '@/components/styled-select';

import { Clock, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface TimePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

type Period = 'AM' | 'PM';

function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

function formatTime(value: string): string {
  const parsed = parseTime(value);
  if (!parsed) return '';
  const period: Period = parsed.hour >= 12 ? 'PM' : 'AM';
  const hour = parsed.hour % 12 || 12;
  return `${hour}:${String(parsed.minute).padStart(2, '0')} ${period}`;
}

export function TimePicker({
  id,
  value,
  onChange,
  placeholder = 'Select time',
  className = '',
}: TimePickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  /**
   * The panel is placed on the screen (not inside the field), so a table that scrolls sideways
   * can't clip it. It opens below the field, or above when there isn't room.
   */
  const [placement, setPlacement] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0 });
  const parsedValue = parseTime(value);
  const hour12 = parsedValue ? parsedValue.hour % 12 || 12 : 8;
  const minute = parsedValue?.minute ?? 0;
  const period: Period = parsedValue && parsedValue.hour >= 12 ? 'PM' : 'AM';

  useEffect(() => {
    if (!open) return;
    function handleOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    function close(event: Event) {
      // Scrolling the hour or minute list (opened above the page) must not close the panel.
      if (event.target instanceof Element && event.target.closest('[role="listbox"]')) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    // The panel is fixed to the screen, so it would drift from the field on scroll: close instead.
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  function toggle() {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const panelWidth = 288;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8));
      const roomBelow = window.innerHeight - rect.bottom;
      setPlacement(
        roomBelow < 240 && rect.top > roomBelow
          ? { left, bottom: window.innerHeight - rect.top + 8 }
          : { left, top: rect.bottom + 8 },
      );
    }
    setOpen((current) => !current);
  }

  function updateTime(nextHour: number, nextMinute: number, nextPeriod: Period) {
    const hour24 = nextPeriod === 'AM'
      ? nextHour % 12
      : (nextHour % 12) + 12;
    onChange(`${String(hour24).padStart(2, '0')}:${String(nextMinute).padStart(2, '0')}`);
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs rounded-xl border transition cursor-pointer ${
          open
            ? 'border-[var(--krakye-purple)] bg-white ring-2 ring-[var(--krakye-purple)]/20'
            : 'border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 hover:bg-white'
        }`}
      >
        <span className={value ? 'text-[var(--krakye-text)] font-medium' : 'text-[var(--krakye-muted)]'}>
          {formatTime(value) || placeholder}
        </span>
        <span className="flex items-center gap-1.5 text-[var(--krakye-purple)]">
          <Clock className="w-3.5 h-3.5" />
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Choose time"
          style={placement}
          className="fixed z-[70] w-72 rounded-2xl bg-white p-4 shadow-xl border border-purple-100 animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="mb-3">
            <p className="text-xs font-bold text-[var(--krakye-text)]">Choose time</p>
            <p className="mt-0.5 text-[11px] text-[var(--krakye-muted)]">
              {formatTime(value) || 'Pick the hour and minute'}
            </p>
          </div>

          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <label className="block text-[10px] font-semibold text-[var(--krakye-muted)]">
              Hour
              <StyledSelect
                aria-label="Hour"
                value={hour12}
                onChange={(event) => updateTime(Number(event.target.value), minute, period)}
                className="mt-1 w-full rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 px-2.5 py-2.5 text-sm font-semibold text-[var(--krakye-text)] outline-none focus:border-[var(--krakye-purple)] focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
              >
                {Array.from({ length: 12 }, (_, index) => index + 1).map((hour) => (
                  <option key={hour} value={hour}>{hour}</option>
                ))}
              </StyledSelect>
            </label>

            <label className="block text-[10px] font-semibold text-[var(--krakye-muted)]">
              Minute
              <StyledSelect
                aria-label="Minute"
                value={minute}
                onChange={(event) => updateTime(hour12, Number(event.target.value), period)}
                className="mt-1 w-full rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 px-2.5 py-2.5 text-sm font-semibold text-[var(--krakye-text)] outline-none focus:border-[var(--krakye-purple)] focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
              >
                {Array.from({ length: 60 }, (_, value) => value).map((value) => (
                  <option key={value} value={value}>{String(value).padStart(2, '0')}</option>
                ))}
              </StyledSelect>
            </label>

            <div className="flex rounded-xl bg-[var(--krakye-tint)]/70 p-1">
              {(['AM', 'PM'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={period === option}
                  onClick={() => updateTime(hour12, minute, option)}
                  className={`rounded-lg px-2.5 py-2 text-[11px] font-bold transition cursor-pointer ${
                    period === option
                      ? 'bg-[var(--krakye-purple)] text-white shadow-sm'
                      : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)]'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex justify-end border-t border-gray-100 pt-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
