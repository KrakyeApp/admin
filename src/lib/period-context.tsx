'use client';

import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { getTodayYmd } from '@/components/date-picker';
import { getAcademicYears, getTerms, type AcademicYear, type Term } from '@/lib/api-client';
import { clearStoredPeriod, getAccessToken, getStoredPeriod, saveStoredPeriod } from '@/lib/auth-storage';

/** The pages that show the academic year and term chosen in the top bar. */
const PERIOD_PAGES = new Set([
  '/dashboard',
  '/dashboard/attendance',
  '/dashboard/assessment',
  '/dashboard/fees',
  '/dashboard/timetable',
]);

/** What was asked for, by the person or a link. Anything missing or unknown falls back to the current term. */
interface PeriodRequest {
  yearId?: string;
  termId?: string;
  /** A day from a link: its term is the one shown. */
  date?: string;
}

interface Period {
  year: AcademicYear | undefined;
  /** Undefined only when the year has no terms. */
  term: Term | undefined;
}

interface PeriodContextValue extends Period {
  years: AcademicYear[];
  /** Every term of every year. */
  terms: Term[];
  /** The selected year's terms, in order. */
  yearTerms: Term[];
  /** Whether the current term is the one selected. */
  isCurrent: boolean;
  /** False until the years and terms have loaded (or failed to). */
  ready: boolean;
  error: string | null;
  /** Whether the page on screen follows the selector. */
  followsPeriod: boolean;
  setPeriod: (yearId: string, termId?: string) => void;
  backToCurrent: () => void;
  reload: () => void;
}

const PeriodContext = createContext<PeriodContextValue | null>(null);

const day = (value: string) => value.slice(0, 10);

/**
 * The term a year opens on: the one in session today, else the one marked current, else the latest
 * that has started (in the holidays, the term that just ended), else its first.
 */
function defaultTerm(terms: Term[], today: string): Term | undefined {
  return (
    terms.find((term) => term.status !== 'completed' && day(term.startDate) <= today && today <= day(term.endDate))
    ?? terms.find((term) => term.isCurrent)
    ?? terms.filter((term) => day(term.startDate) <= today).at(-1)
    ?? terms[0]
  );
}

function resolvePeriod(request: PeriodRequest, years: AcademicYear[], terms: Term[]): Period {
  const today = getTodayYmd();
  const termsOf = (yearId: string) => terms.filter((term) => term.academicYearId === yearId);
  const { date } = request;
  const term =
    terms.find((item) => item._id === request.termId && (!request.yearId || item.academicYearId === request.yearId))
    ?? (date ? terms.find((item) => day(item.startDate) <= date && date <= day(item.endDate)) : undefined);
  const year =
    years.find((item) => item._id === (term?.academicYearId ?? request.yearId))
    ?? years.find((item) => item.isCurrent)
    ?? years[0];
  return { year, term: term ?? (year ? defaultTerm(termsOf(year._id), today) : undefined) };
}

function linkRequest(params: { get: (name: string) => string | null }): PeriodRequest | null {
  const yearId = params.get('yearId') || undefined;
  const termId = params.get('termId') || undefined;
  const date = params.get('date') || undefined;
  return yearId || termId || date ? { yearId, termId, date } : null;
}

/** So a refresh keeps the term chosen here rather than going back to the one in the link. */
function dropLinkPeriod() {
  const url = new URL(window.location.href);
  const before = url.search;
  for (const name of ['yearId', 'termId', 'date']) url.searchParams.delete(name);
  if (url.search !== before) window.history.replaceState(null, '', `${url.pathname}${url.search}`);
}

/** Opens the term a link points to. Apart from the provider so only it waits on the query string. */
function PeriodFromLink({ onLink }: { onLink: (request: PeriodRequest) => void }) {
  const params = useSearchParams();
  useEffect(() => {
    const request = linkRequest(params);
    if (request) void Promise.resolve().then(() => onLink(request));
  }, [params, onLink]);
  return null;
}

/** The academic year and term chosen in the top bar, shared by every page that follows it. */
export function PeriodProvider({ children }: { children: ReactNode }) {
  const followsPeriod = PERIOD_PAGES.has(usePathname());
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [request, setRequest] = useState<PeriodRequest>(() => getStoredPeriod() ?? {});

  // Fetched again on coming back from a page that doesn't follow it, where years and terms are edited.
  useEffect(() => {
    const token = getAccessToken();
    if (!followsPeriod || !token) return;
    let cancelled = false;
    Promise.all([getAcademicYears(token), getTerms(token)])
      .then(([yearsRes, termsRes]) => {
        if (cancelled) return;
        setYears([...yearsRes.academicYears].sort((a, b) => b.startDate.localeCompare(a.startDate)));
        setTerms([...termsRes.terms].sort((a, b) => a.startDate.localeCompare(b.startDate)));
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Terms could not be loaded.');
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [followsPeriod, reloadKey]);

  const { year, term } = useMemo(() => resolvePeriod(request, years, terms), [request, years, terms]);
  const current = useMemo(() => resolvePeriod({}, years, terms), [years, terms]);
  const isCurrent = year?._id === current.year?._id && term?._id === current.term?._id;
  const yearTerms = useMemo(() => terms.filter((item) => item.academicYearId === year?._id), [terms, year?._id]);

  // Only a different term is remembered, so the screens move on by themselves when a new term starts.
  const yearId = year?._id;
  const termId = term?._id;
  useEffect(() => {
    if (!yearId) return;
    if (isCurrent) clearStoredPeriod();
    else saveStoredPeriod({ yearId, termId });
  }, [yearId, termId, isCurrent]);

  const setPeriod = useCallback((nextYearId: string, nextTermId?: string) => {
    setRequest({ yearId: nextYearId, termId: nextTermId });
    dropLinkPeriod();
  }, []);
  const backToCurrent = useCallback(() => {
    setRequest({});
    dropLinkPeriod();
  }, []);
  const followLink = useCallback((link: PeriodRequest) => {
    // A link with only a year keeps the chosen term when it is in that year.
    setRequest((previous) => (link.termId || link.date ? link : { ...link, termId: previous.termId }));
  }, []);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  const value = useMemo(
    () => ({
      years, terms, yearTerms, year, term, isCurrent, ready, error, followsPeriod, setPeriod, backToCurrent, reload,
    }),
    [years, terms, yearTerms, year, term, isCurrent, ready, error, followsPeriod, setPeriod, backToCurrent, reload],
  );

  return (
    <PeriodContext.Provider value={value}>
      {followsPeriod ? (
        <Suspense fallback={null}>
          <PeriodFromLink onLink={followLink} />
        </Suspense>
      ) : null}
      {children}
    </PeriodContext.Provider>
  );
}

export function usePeriod() {
  const context = useContext(PeriodContext);
  if (!context) throw new Error('usePeriod must be used inside PeriodProvider');
  return context;
}
