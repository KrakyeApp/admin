'use client';

import { Check, Search } from 'lucide-react';
import Image from 'next/image';
import { useMemo, useState, type ReactNode } from 'react';
import { canOptimizeImage } from '@/lib/images';

export interface PickItem {
  id: string;
  title: string;
  subtitle?: string;
  /** A photo; without one the item shows its initials (people) or `icon`. */
  photoUrl?: string | null;
  icon?: ReactNode;
  /** A small label on the right, e.g. "Was in this class". */
  badge?: ReactNode;
  /** Extra words the search should match, e.g. a student ID. */
  keywords?: string;
}

interface PickListProps {
  items: PickItem[];
  /** Selected ids. Single-select lists hold at most one. */
  selected: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  searchPlaceholder?: string;
  /** Shown when there is nothing to pick at all. */
  emptyText: string;
  label: string;
}

function initials(title: string) {
  const parts = title.trim().split(/\s+/).filter(Boolean);
  return `${parts[0]?.[0] ?? ''}${parts.length > 1 ? parts[parts.length - 1][0] : ''}`.toUpperCase() || '?';
}

/** A searchable list to pick one item (or several) in a modal: avatar, name, detail, tick. */
export function PickList({ items, selected, onChange, multiple, searchPlaceholder = 'Search', emptyText, label }: PickListProps) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => `${item.title} ${item.subtitle ?? ''} ${item.keywords ?? ''}`.toLowerCase().includes(q));
  }, [items, query]);

  const toggle = (id: string) => {
    const isOn = selected.includes(id);
    if (multiple) onChange(isOn ? selected.filter((x) => x !== id) : [...selected, id]);
    else onChange(isOn ? [] : [id]);
  };

  return (
    <div className="flex min-h-0 flex-col">
      {items.length > 6 ? (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full rounded-xl border border-[var(--krakye-border)] bg-white py-2.5 pl-9 pr-3 text-sm focus:border-[var(--krakye-purple)] focus:outline-none"
          />
        </div>
      ) : null}
      <div
        className="max-h-[50vh] overflow-y-auto rounded-2xl border border-gray-200/70 bg-white"
        role="listbox"
        aria-label={label}
        aria-multiselectable={multiple || undefined}
      >
        {shown.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-[var(--krakye-muted)]">
            {items.length === 0 ? emptyText : 'Nothing matches your search.'}
          </p>
        ) : (
          shown.map((item, index) => {
            const isOn = selected.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={isOn}
                onClick={() => toggle(item.id)}
                className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition cursor-pointer ${index > 0 ? 'border-t border-gray-100' : ''} ${
                  isOn ? 'bg-[var(--krakye-tint)]' : 'hover:bg-gray-50'
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-[10px] font-bold text-[var(--krakye-purple)]">
                  {item.photoUrl ? (
                    <Image src={item.photoUrl} alt="" width={32} height={32} unoptimized={!canOptimizeImage(item.photoUrl)} className="h-full w-full object-cover" />
                  ) : (
                    item.icon ?? initials(item.title)
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-gray-800">{item.title}</span>
                  {item.subtitle ? <span className="block truncate text-[11px] text-gray-500">{item.subtitle}</span> : null}
                </span>
                {item.badge ? <span className="shrink-0">{item.badge}</span> : null}
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center border ${multiple ? 'rounded-md' : 'rounded-full'} ${
                    isOn ? 'border-[var(--krakye-purple)] bg-[var(--krakye-purple)] text-white' : 'border-gray-300'
                  }`}
                >
                  {isOn ? <Check className="h-3 w-3" /> : null}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
