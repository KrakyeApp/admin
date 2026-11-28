'use client';

import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import countries from 'world-countries';

interface CountryOption {
  code: string;
  name: string;
  flag: string;
}

const COUNTRY_OPTIONS: CountryOption[] = countries
  .map((c) => ({
    code: c.cca2,
    name: c.name.common,
    flag: c.flag,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export function getCountryLabel(code: string): string {
  const upper = code.trim().toUpperCase();
  const match = COUNTRY_OPTIONS.find((c) => c.code === upper);
  return match ? `${match.flag} ${match.name} (${match.code})` : upper;
}

interface CountryPickerProps {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  className?: string;
}

export function CountryPicker({ id, value, onChange, className = '' }: CountryPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const normalized = value.trim().toUpperCase();
  const selected = useMemo(
    () => COUNTRY_OPTIONS.find((c) => c.code === normalized) ?? null,
    [normalized],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_OPTIONS;
    return COUNTRY_OPTIONS.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => {
        setQuery('');
        searchInputRef.current?.focus();
      });
    }
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className="truncate flex items-center gap-2 text-[var(--krakye-text)]">
          {selected ? (
            <>
              <span className="text-base leading-none">{selected.flag}</span>
              <span className="truncate">{selected.name}</span>
              <span className="text-xs text-[var(--krakye-muted)]">({selected.code})</span>
            </>
          ) : (
            <span className="text-[var(--krakye-muted)]">
              {normalized || 'Select country…'}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--krakye-muted)] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute z-50 mt-1.5 w-full min-w-[240px] rounded-2xl bg-white border border-[var(--krakye-border)] shadow-xl overflow-hidden">
          <div className="p-2 border-b border-gray-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--krakye-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search country or code..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20 focus:border-[var(--krakye-purple)]"
              />
            </div>
          </div>

          <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-[var(--krakye-muted)]">
                No matching countries
              </li>
            ) : (
              filtered.map((c) => {
                const isSelected = c.code === normalized;
                return (
                  <li key={c.code}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(c.code);
                        setOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--krakye-tint)] text-[var(--krakye-purple)] font-semibold'
                          : 'text-[var(--krakye-text)] hover:bg-gray-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-sm leading-none shrink-0">{c.flag}</span>
                        <span className="truncate">{c.name}</span>
                        <span className="text-[11px] text-[var(--krakye-muted)] shrink-0">
                          {c.code}
                        </span>
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
