'use client';

import { Building2 } from 'lucide-react';

export type AccountType = 'owner' | 'staff';

const STORAGE_KEY = 'krakye.signInAs';

/** The last way this browser signed in, so returning staff don't have to pick again. */
export function readSavedSignIn(): { accountType: AccountType; schoolCode: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as {
      accountType?: string;
      schoolCode?: string;
    } | null;
    if (saved?.accountType !== 'owner' && saved?.accountType !== 'staff') return null;
    return { accountType: saved.accountType, schoolCode: saved.schoolCode ?? '' };
  } catch {
    return null;
  }
}

export function saveSignIn(accountType: AccountType, schoolCode: string): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ accountType, schoolCode: accountType === 'staff' ? schoolCode : '' }),
  );
}

const OPTIONS: Array<{ id: AccountType; title: string; hint: string }> = [
  {
    id: 'owner',
    title: 'School Owner',
    hint: 'The person who registered the school. Sign in with your email and password.',
  },
  {
    id: 'staff',
    title: 'Staff Member',
    hint: 'Anyone your school gave access to. You also need your school code.',
  },
];

/**
 * Who is signing in. Like a cloud console's root user and its other users: the owner signs in
 * with email and password; everyone else also gives the school code, because the same email
 * can have an account (with its own password) at more than one school.
 */
export function AccountTypePicker({
  value,
  onChange,
}: {
  value: AccountType;
  onChange: (next: AccountType) => void;
}) {
  const current = OPTIONS.find((option) => option.id === value) ?? OPTIONS[0];
  return (
    <div>
      <div
        role="radiogroup"
        aria-label="Sign in as"
        className="relative grid grid-cols-2 rounded-full bg-[var(--krakye-tint)]/70 p-1"
      >
        {/* The white pill slides under the chosen option. */}
        <span
          aria-hidden="true"
          className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform duration-200 ease-out ${
            value === 'staff' ? 'translate-x-full' : ''
          }`}
        />
        {OPTIONS.map((option) => {
          const selected = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.id)}
              className={`relative z-10 cursor-pointer rounded-full py-2 text-sm font-semibold transition-colors ${
                selected ? 'text-[var(--krakye-purple)]' : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
              }`}
            >
              {option.title}
            </button>
          );
        })}
      </div>
      <p className="mt-2 px-1 text-xs leading-relaxed text-[var(--krakye-muted)]">{current.hint}</p>
    </div>
  );
}

const INPUT_CLASS =
  'w-full pl-10 pr-4 py-2.5 text-sm uppercase rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 focus:border-[var(--krakye-purple)] transition';

/** The school code staff sign in with. */
export function SchoolCodeField({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <div>
      <label htmlFor="schoolCode" className="mb-1.5 block text-xs font-semibold text-[var(--krakye-text)]">
        School Code
      </label>
      <div className="relative">
        <Building2 className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--krakye-muted)]" />
        <input
          id="schoolCode"
          type="text"
          required
          autoComplete="organization"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. KRA001"
          className={INPUT_CLASS}
        />
      </div>
      <p className="mt-1.5 text-[11px] text-[var(--krakye-muted)]">
        Your school&apos;s administrator can give you this code.
      </p>
    </div>
  );
}
