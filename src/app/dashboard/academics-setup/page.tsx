'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  Archive,
  BarChart3,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Flag,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { PromotionModal } from '@/components/admissions/promotion-modal';
import { ConfirmModal } from '@/components/confirm-modal';
import { DatePicker } from '@/components/date-picker';
import {
  ApiClientError,
  createAcademicEvent,
  createAcademicYear,
  createTerm,
  deleteAcademicEvent,
  deleteAcademicYear,
  deleteTerm,
  getAcademicEvents,
  getAcademicYearOverview,
  getAcademicYears,
  getTerms,
  updateAcademicYear,
  updateTerm,
  type AcademicEvent,
  type AcademicEventCategory,
  type AcademicYear,
  type AcademicYearOverview,
  type AcademicYearStatus,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { LoadingCap } from '@/components/loading-states';

const EVENT_CATEGORY_LABELS: Record<AcademicEventCategory, string> = {
  registration: 'Registration',
  admission: 'Admission',
  assessment: 'Assessment',
  examination: 'Examination',
  holiday: 'Holiday',
  vacation: 'Vacation / Break',
  resumption: 'Resumption',
  report_card: 'Report Card',
  event: 'School Event',
};

const YEAR_STATUS_BADGE: Record<AcademicYearStatus, string> = {
  planned: 'bg-blue-50 text-blue-700',
  active: 'bg-emerald-50 text-emerald-700',
  completed: 'bg-purple-50 text-[var(--krakye-purple)]',
  archived: 'bg-gray-100 text-gray-500',
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function toInputDate(iso: string): string {
  return iso.slice(0, 10);
}

function getYearProgress(startIso: string, endIso: string): {
  percent: number;
  label: string;
} {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  const now = Date.now();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return { percent: 0, label: 'Scheduled' };
  }
  if (now < start) return { percent: 0, label: 'Upcoming' };
  if (now > end) return { percent: 100, label: 'Date range passed' };
  const pct = Math.round(((now - start) / (end - start)) * 100);
  return { percent: pct, label: `${pct}% elapsed` };
}

function getTermWeeks(startIso: string, endIso: string): string {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return '';
  const weeks = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24 * 7)));
  return `${weeks}w`;
}

export default function AcademicYearsPage() {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [termsByYear, setTermsByYear] = useState<Record<string, Term[]>>({});
  const [expandedYearIds, setExpandedYearIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showArchivedYears, setShowArchivedYears] = useState(false);

  const archivedYearCount = years.filter((year) => year.status === 'archived').length;
  const visibleYears = showArchivedYears
    ? years
    : years.filter((year) => year.status !== 'archived');

  // Academic Year Modal
  const [yearModalOpen, setYearModalOpen] = useState(false);
  const [editingYearId, setEditingYearId] = useState<string | null>(null);
  const [yearName, setYearName] = useState('');
  const [yearDescription, setYearDescription] = useState('');
  const [yearStart, setYearStart] = useState('');
  const [yearEnd, setYearEnd] = useState('');
  const [yearStatus, setYearStatus] = useState<AcademicYearStatus>('active');
  const [yearCurrent, setYearCurrent] = useState(true);
  const [savingYear, setSavingYear] = useState(false);

  // Key Dates / Events (Informational)
  const [eventsByYear, setEventsByYear] = useState<Record<string, AcademicEvent[]>>({});
  const [eventModalYearId, setEventModalYearId] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [eventCategory, setEventCategory] = useState<AcademicEventCategory>('event');
  const [eventStart, setEventStart] = useState('');
  const [eventEnd, setEventEnd] = useState('');
  const [eventDesc, setEventDesc] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);

  // Overview / Close Year Modal
  const [overviewTarget, setOverviewTarget] = useState<{
    year: AcademicYear;
    data: AcademicYearOverview;
  } | null>(null);
  const [closingYear, setClosingYear] = useState(false);
  const [promotionOpen, setPromotionOpen] = useState(false);
  const mustPromote = (overviewTarget?.data.toPromote.total ?? 0) > 0
    && !['completed', 'archived'].includes(overviewTarget?.year.status ?? '');

  // Term Modal
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [termYearId, setTermYearId] = useState<string>('');
  const [editingTermId, setEditingTermId] = useState<string | null>(null);
  const [termName, setTermName] = useState('');
  const [termSeq, setTermSeq] = useState('1');
  const [termStart, setTermStart] = useState('');
  const [termEnd, setTermEnd] = useState('');
  const [termCurrent, setTermCurrent] = useState(true);
  const [savingTerm, setSavingTerm] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'year'; year: AcademicYear }
    | { kind: 'term'; yearId: string; term: Term }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const loadTermsForYear = useCallback(async (yearId: string) => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const [termsRes, eventsRes] = await Promise.all([
        getTerms(token, yearId),
        getAcademicEvents(token, yearId),
      ]);
      setTermsByYear((prev) => ({ ...prev, [yearId]: termsRes.terms }));
      setEventsByYear((prev) => ({ ...prev, [yearId]: eventsRes.events }));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load terms.');
    }
  }, []);

  const loadYears = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const res = await getAcademicYears(token);
      const sortedYears = [...res.academicYears].sort(
        (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
      );
      setYears(sortedYears);
      const current = sortedYears.find((y) => y.isCurrent) ?? sortedYears[0];
      if (current) {
        setExpandedYearIds((prev) =>
          Object.keys(prev).length === 0 ? { [current._id]: true } : prev,
        );
      }
      await Promise.all(sortedYears.map((y) => loadTermsForYear(y._id)));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load academic years.');
    } finally {
      setLoading(false);
    }
  }, [loadTermsForYear]);

  useEffect(() => {
    void Promise.resolve().then(() => loadYears());
  }, [loadYears]);

  async function toggleExpandYear(yearId: string) {
    const nextOpen = !expandedYearIds[yearId];
    setExpandedYearIds((prev) => ({ ...prev, [yearId]: nextOpen }));
    if (nextOpen && !termsByYear[yearId]) {
      await loadTermsForYear(yearId);
    }
  }

  // --- Academic Year Handlers ---
  function openCreateYear() {
    setError(null);
    setEditingYearId(null);
    setYearName('');
    setYearDescription('');
    setYearStart('');
    setYearEnd('');
    setYearStatus('active');
    setYearCurrent(years.length === 0);
    setYearModalOpen(true);
  }

  function openEditYear(year: AcademicYear) {
    setError(null);
    setEditingYearId(year._id);
    setYearName(year.name);
    setYearDescription(year.description ?? '');
    setYearStart(toInputDate(year.startDate));
    setYearEnd(toInputDate(year.endDate));
    setYearStatus(year.status);
    setYearCurrent(year.isCurrent);
    setYearModalOpen(true);
  }

  async function openOverviewModal(year: AcademicYear) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    try {
      const data = await getAcademicYearOverview(token, year._id);
      setOverviewTarget({ year, data });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load year overview.');
    }
  }

  async function handleUpdateYearLifecycle(status: 'completed' | 'archived') {
    if (!overviewTarget) return;
    const token = getAccessToken();
    if (!token) return;
    setClosingYear(true);
    try {
      await updateAcademicYear(token, overviewTarget.year._id, {
        status,
        isCurrent: false,
      });
      setOverviewTarget(null);
      await loadYears();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update year status.');
    } finally {
      setClosingYear(false);
    }
  }

  async function handleCreateEvent(e: FormEvent) {
    e.preventDefault();
    if (!eventModalYearId) return;
    const token = getAccessToken();
    if (!token) return;
    setSavingEvent(true);
    setError(null);
    try {
      await createAcademicEvent(token, {
        academicYearId: eventModalYearId,
        title: eventTitle.trim(),
        category: eventCategory,
        startDate: eventStart,
        ...(eventEnd ? { endDate: eventEnd } : {}),
        ...(eventDesc.trim() ? { description: eventDesc.trim() } : {}),
      });
      const yId = eventModalYearId;
      setEventModalYearId(null);
      await loadTermsForYear(yId);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to create key date.');
    } finally {
      setSavingEvent(false);
    }
  }

  async function handleDeleteEvent(yearId: string, eventId: string) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await deleteAcademicEvent(token, eventId);
      await loadTermsForYear(yearId);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete key date.');
    }
  }

  async function handleYearSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setSavingYear(true);

    try {
      if (editingYearId) {
        await updateAcademicYear(token, editingYearId, {
          name: yearName.trim(),
          description: yearDescription.trim() ? yearDescription.trim() : null,
          startDate: yearStart,
          endDate: yearEnd,
          status: yearStatus,
          isCurrent: yearCurrent,
        });
      } else {
        await createAcademicYear(token, {
          name: yearName.trim(),
          ...(yearDescription.trim() ? { description: yearDescription.trim() } : {}),
          startDate: yearStart,
          endDate: yearEnd,
          status: yearStatus,
          isCurrent: yearCurrent,
        });
      }
      setYearModalOpen(false);
      await loadYears();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : editingYearId
            ? 'Failed to update academic year.'
            : 'Failed to create academic year.',
      );
    } finally {
      setSavingYear(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setDeleting(true);

    try {
      if (deleteTarget.kind === 'year') {
        await deleteAcademicYear(token, deleteTarget.year._id);
        setDeleteTarget(null);
        await loadYears();
      } else {
        await deleteTerm(token, deleteTarget.term._id);
        const yearId = deleteTarget.yearId;
        setDeleteTarget(null);
        await loadTermsForYear(yearId);
      }
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : deleteTarget.kind === 'year'
            ? 'Failed to delete academic year.'
            : 'Failed to delete term.',
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  // --- Term Handlers ---
  function openCreateTerm(yearId: string) {
    setError(null);
    const existingTerms = termsByYear[yearId] ?? [];
    setTermYearId(yearId);
    setEditingTermId(null);
    setTermName('');
    setTermSeq(String(existingTerms.length + 1));
    setTermStart('');
    setTermEnd('');
    setTermCurrent(existingTerms.length === 0);
    setTermModalOpen(true);
  }

  function openEditTerm(yearId: string, term: Term) {
    setError(null);
    setTermYearId(yearId);
    setEditingTermId(term._id);
    setTermName(term.name);
    setTermSeq(String(term.sequence));
    setTermStart(toInputDate(term.startDate));
    setTermEnd(toInputDate(term.endDate));
    setTermCurrent(term.isCurrent);
    setTermModalOpen(true);
  }

  async function handleTermSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !termYearId) return;
    setError(null);
    setSavingTerm(true);

    try {
      if (editingTermId) {
        await updateTerm(token, editingTermId, {
          name: termName.trim(),
          sequence: Number(termSeq),
          startDate: termStart,
          endDate: termEnd,
          isCurrent: termCurrent,
        });
      } else {
        await createTerm(token, {
          academicYearId: termYearId,
          name: termName.trim(),
          sequence: Number(termSeq),
          startDate: termStart,
          endDate: termEnd,
          isCurrent: termCurrent,
        });
      }
      setTermModalOpen(false);
      setExpandedYearIds((prev) => ({ ...prev, [termYearId]: true }));
      await loadTermsForYear(termYearId);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : editingTermId
            ? 'Failed to update term.'
            : 'Failed to create term.',
      );
    } finally {
      setSavingTerm(false);
    }
  }

  const currentYear = years.find((y) => y.isCurrent) ?? years[0] ?? null;
  const currentYearProgress = currentYear
    ? getYearProgress(currentYear.startDate, currentYear.endDate)
    : null;
  const currentTerms = currentYear ? (termsByYear[currentYear._id] ?? []) : [];
  const activeTerm = currentTerms.find((t) => t.isCurrent) ?? null;

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
<div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <CalendarDays className="w-3.5 h-3.5" />
                Academic Calendar
              </span>
              {currentYear && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {currentYear.name}
                  {activeTerm ? ` · ${activeTerm.name}` : ''}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-white tracking-tight">Academic Years</h1>
            <p className="text-sm text-white/80 max-w-xl">
              {currentYear && currentYearProgress
                ? `${formatDate(currentYear.startDate)} – ${formatDate(currentYear.endDate)} · ${currentYearProgress.label}`
                : 'Manage your school’s academic years and their terms in one place.'}
            </p>

            {currentYear && currentYearProgress && currentTerms.length > 0 && (
              <div className="pt-1 max-w-xs flex items-center gap-2.5">
                <div className="flex-1 h-1.5 rounded-full bg-white/25 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-500"
                    style={{ width: `${currentYearProgress.percent}%` }}
                  />
                </div>
                <span className="text-[11px] font-semibold text-white/90">
                  {currentYearProgress.percent}%
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={openCreateYear}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm self-start sm:self-auto shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Academic Year
          </button>
        </div>

        <BrandBannerIllustration />
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && archivedYearCount > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            aria-pressed={showArchivedYears}
            onClick={() => setShowArchivedYears((show) => !show)}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--krakye-border)] bg-[var(--krakye-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--krakye-muted)] hover:border-[var(--krakye-purple)]/40 hover:text-[var(--krakye-purple)] transition cursor-pointer"
          >
            <Archive className="w-4 h-4" />
            {showArchivedYears ? 'Hide archived' : `Show archived (${archivedYearCount})`}
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-sm">
          <LoadingCap label="Loading academic years..." className="py-10" />
        </div>
      ) : years.length === 0 ? (
        <div className="bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-sm">
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <CalendarDays className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              No academic years yet
            </p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              Click &ldquo;New Academic Year&rdquo; to create your first academic calendar year.
            </p>
          </div>
        </div>
      ) : visibleYears.length === 0 ? (
        <div className="bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-sm">
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <Archive className="w-8 h-8 text-[var(--krakye-muted)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              All academic years are archived
            </p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              Use &ldquo;Show archived&rdquo; above to view them.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {visibleYears.map((year) => {
            const expanded = Boolean(expandedYearIds[year._id]);
            const terms = termsByYear[year._id] ?? [];
            const progress = getYearProgress(year.startDate, year.endDate);

            return (
              <section
                key={year._id}
                className={`group/year bg-[var(--krakye-surface)] rounded-3xl border shadow-sm overflow-hidden transition-all duration-200 ${
                  year.isCurrent
                    ? 'border-[var(--krakye-purple)]/35 ring-1 ring-[var(--krakye-purple)]/10'
                    : 'border-[var(--krakye-border)]/70 hover:border-purple-200'
                }`}
              >
                {/* Clean Academic Year Header Row */}
                <div className="px-5 py-4 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => void toggleExpandYear(year._id)}
                    className="flex items-center gap-3 text-left cursor-pointer min-w-0"
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition ${
                        year.isCurrent
                          ? 'bg-[var(--krakye-tint)] text-[var(--krakye-purple)]'
                          : 'bg-gray-100 text-gray-500 group-hover/year:bg-[var(--krakye-tint)] group-hover/year:text-[var(--krakye-purple)]'
                      }`}
                    >
                      {expanded ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-[var(--krakye-text)] truncate">
                          {year.name}
                        </h2>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${YEAR_STATUS_BADGE[year.status]}`}
                        >
                          {year.status}
                        </span>
                        {year.isCurrent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Current
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--krakye-muted)] mt-0.5">
                        {formatDate(year.startDate)} – {formatDate(year.endDate)}
                        {year.description ? ` · ${year.description}` : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-3 shrink-0">
                    {/* Subtle inline progress (only when year has terms) */}
                    {terms.length > 0 && (
                      <div className="hidden sm:flex items-center gap-2 w-28">
                        <div className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              year.isCurrent ? 'bg-[var(--krakye-purple)]' : 'bg-gray-300'
                            }`}
                            style={{ width: `${progress.percent}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[var(--krakye-muted)]">
                          {progress.percent}%
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => void openOverviewModal(year)}
                        aria-label={`Overview & close ${year.name}`}
                        title="Year overview & lifecycle"
                        className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                      >
                        <BarChart3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditYear(year)}
                        aria-label={`Edit ${year.name}`}
                        className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'year', year })}
                        aria-label={`Delete ${year.name}`}
                        className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Nested Terms Timeline (3 per row, compact) */}
                {expanded && (
                  <div className="px-5 sm:px-6 pb-5 pt-4 bg-[var(--krakye-bg)]/35">
                    {terms.length === 0 ? (
                      <div className="py-5 text-center rounded-2xl border border-dashed border-[var(--krakye-border)] bg-white/60 text-xs text-[var(--krakye-muted)]">
                        No terms in {year.name} yet.{' '}
                        <button
                          type="button"
                          onClick={() => openCreateTerm(year._id)}
                          className="font-semibold text-[var(--krakye-purple)] hover:underline cursor-pointer"
                        >
                          Add your first term
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5 gap-y-2 max-w-3xl">
                        {terms.map((term) => {
                          const termProg = getYearProgress(term.startDate, term.endDate);
                          const weeks = getTermWeeks(term.startDate, term.endDate);

                          return (
                            <div
                              key={term._id}
                              className="relative pl-4"
                            >
                              {/* Vertical Timeline Rail */}
                              <div
                                className={`absolute left-[11px] top-3 bottom-3 w-px ${
                                  term.isCurrent
                                    ? 'bg-gradient-to-b from-[var(--krakye-purple)]/50 via-[var(--krakye-purple)]/20 to-transparent'
                                    : 'bg-gray-200/80'
                                }`}
                              />

                              <div
                                className={`group/term relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 transition-all duration-150 ${
                                  term.isCurrent
                                    ? 'bg-white shadow-xs ring-1 ring-[var(--krakye-purple)]/25'
                                    : 'bg-gray-100/75 hover:bg-white/90'
                                }`}
                              >
                                {/* Timeline Node */}
                                <span
                                  className={`relative z-10 -ml-6.5 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ring-4 ring-[#F7F5FC] transition-transform group-hover/term:scale-110 ${
                                    term.isCurrent
                                      ? 'bg-gradient-to-br from-[var(--krakye-purple)] to-violet-500 text-white shadow-sm'
                                      : 'bg-gray-200/90 text-gray-500'
                                  }`}
                                >
                                  {term.sequence}
                                </span>

                                {/* Full-width content */}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <Link
                                      href={`/dashboard/academics-setup/terms/${term._id}`}
                                      className="flex items-center gap-1.5 min-w-0 flex-1 group-hover/term:text-[var(--krakye-purple)] transition"
                                    >
                                      <p
                                        className={`text-sm font-bold truncate ${
                                          term.isCurrent
                                            ? 'text-[var(--krakye-text)]'
                                            : 'text-gray-600 group-hover/term:text-[var(--krakye-purple)]'
                                        }`}
                                      >
                                        {term.name}
                                      </p>
                                      {weeks && (
                                        <span className="px-1 py-px rounded bg-gray-200/65 text-[9px] font-semibold text-gray-500 shrink-0 leading-tight">
                                          {weeks}
                                        </span>
                                      )}
                                    </Link>

                                    <div className="flex items-center gap-0.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => openEditTerm(year._id, term)}
                                        aria-label={`Edit ${term.name}`}
                                        className="p-1 rounded-full text-gray-400 hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDeleteTarget({ kind: 'term', yearId: year._id, term })
                                        }
                                        aria-label={`Delete ${term.name}`}
                                        className="p-1 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>

                                  <Link
                                    href={`/dashboard/academics-setup/terms/${term._id}`}
                                    className="block"
                                  >
                                    <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5 truncate">
                                      {formatDate(term.startDate)} – {formatDate(term.endDate)}
                                    </p>

                                    <div className="mt-1.5 flex items-center gap-2 w-full">
                                      <div className="flex-1 h-1 rounded-full bg-gray-200/80 overflow-hidden">
                                        <div
                                          className={`h-full rounded-full ${
                                            term.isCurrent
                                              ? 'bg-[var(--krakye-purple)]'
                                              : 'bg-gray-400/60'
                                          }`}
                                          style={{ width: `${termProg.percent}%` }}
                                        />
                                      </div>
                                      <span className="text-[10px] font-medium text-[var(--krakye-muted)] shrink-0">
                                        {termProg.percent}%
                                      </span>
                                    </div>
                                  </Link>
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {/* Compact + button next to the last term */}
                        <div className="flex items-center pl-4">
                          <button
                            type="button"
                            onClick={() => openCreateTerm(year._id)}
                            aria-label={`Add term to ${year.name}`}
                            title="Add term"
                            className="w-10 h-10 rounded-full border border-dashed border-[var(--krakye-border)] hover:border-[var(--krakye-purple)] bg-white/60 hover:bg-[var(--krakye-tint)] text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] flex items-center justify-center transition cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Informational Key Dates & Events */}
                    <div className="mt-4 pt-4 border-t border-[var(--krakye-border)]/60 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Flag className="w-3.5 h-3.5 text-[var(--krakye-purple)]" />
                          <span className="text-xs font-bold text-[var(--krakye-text)]">
                            Key Dates &amp; Activities
                          </span>
                          <span className="text-[10px] text-[var(--krakye-muted)]">
                            (Informational)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEventModalYearId(year._id);
                            setEventTitle('');
                            setEventCategory('event');
                            setEventStart('');
                            setEventEnd('');
                            setEventDesc('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-gray-200 hover:border-[var(--krakye-purple)] text-[11px] font-semibold text-gray-700 hover:text-[var(--krakye-purple)] transition cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Add Key Date
                        </button>
                      </div>

                      {(eventsByYear[year._id] ?? []).length === 0 ? (
                        <p className="text-[11px] text-[var(--krakye-muted)]">
                          No key dates recorded yet (e.g. registration, holidays, exams, or report card day).
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {(eventsByYear[year._id] ?? []).map((ev) => (
                            <div
                              key={ev._id}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-gray-200/80 text-xs shadow-2xs"
                            >
                              <span className="px-1.5 py-0.5 rounded-md bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-semibold">
                                {EVENT_CATEGORY_LABELS[ev.category]}
                              </span>
                              <span className="font-semibold text-gray-800">{ev.title}</span>
                              <span className="text-[11px] text-[var(--krakye-muted)]">
                                {formatDate(ev.startDate)}
                                {ev.endDate ? ` – ${formatDate(ev.endDate)}` : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleDeleteEvent(year._id, ev._id)}
                                aria-label={`Delete ${ev.title}`}
                                className="w-8 h-8 inline-flex items-center justify-center shrink-0 text-gray-400 hover:text-red-500 transition cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Academic Year Modal */}
      {yearModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {editingYearId ? 'Edit Academic Year' : 'New Academic Year'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setYearModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleYearSubmit} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="yearName" className="block text-xs font-semibold mb-1.5">
                    Year Name
                  </label>
                  <input
                    id="yearName"
                    type="text"
                    required
                    value={yearName}
                    onChange={(e) => setYearName(e.target.value)}
                    placeholder="e.g. 2026/2027"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
                <div>
                  <label htmlFor="yearStatus" className="block text-xs font-semibold mb-1.5">
                    Status
                  </label>
                  <StyledSelect
                    id="yearStatus"
                    value={yearStatus}
                    onChange={(e) => setYearStatus(e.target.value as AcademicYearStatus)}
                    className="w-full px-3 py-2.5 text-xs font-semibold rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  >
                    <option value="planned">Planned</option>
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </StyledSelect>
                </div>
              </div>

              <div>
                <label htmlFor="yearDescription" className="block text-xs font-semibold mb-1.5">
                  Description / Remarks (Optional)
                </label>
                <input
                  id="yearDescription"
                  type="text"
                  value={yearDescription}
                  onChange={(e) => setYearDescription(e.target.value)}
                  placeholder="e.g. Regular 3-term calendar"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="yearStart" className="block text-xs font-semibold mb-1.5">
                    Start Date
                  </label>
                  <DatePicker
                    id="yearStart"
                    required
                    value={yearStart}
                    onChange={setYearStart}
                    placeholder="Select start date"
                  />
                </div>
                <div>
                  <label htmlFor="yearEnd" className="block text-xs font-semibold mb-1.5">
                    End Date
                  </label>
                  <DatePicker
                    id="yearEnd"
                    required
                    value={yearEnd}
                    onChange={setYearEnd}
                    placeholder="Select end date"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--krakye-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={yearCurrent}
                  onChange={(e) => setYearCurrent(e.target.checked)}
                  className="h-4 w-4 accent-[var(--krakye-purple)]"
                />
                Set as current academic year
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setYearModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingYear}
                  className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {savingYear ? 'Saving...' : editingYearId ? 'Save Changes' : 'Add Academic Year'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Term Modal */}
      {termModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <CalendarRange className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {editingTermId ? 'Edit Term' : 'New Term'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTermModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTermSubmit} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="termName" className="block text-xs font-semibold mb-1.5">
                    Term Name
                  </label>
                  <input
                    id="termName"
                    type="text"
                    required
                    value={termName}
                    onChange={(e) => setTermName(e.target.value)}
                    placeholder="e.g. Term 1"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
                <div>
                  <label htmlFor="termSeq" className="block text-xs font-semibold mb-1.5">
                    Order
                  </label>
                  <input
                    id="termSeq"
                    type="number"
                    min={1}
                    required
                    value={termSeq}
                    onChange={(e) => setTermSeq(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="termStart" className="block text-xs font-semibold mb-1.5">
                    Start Date
                  </label>
                  <DatePicker
                    id="termStart"
                    required
                    value={termStart}
                    onChange={setTermStart}
                    placeholder="Select start date"
                  />
                </div>
                <div>
                  <label htmlFor="termEnd" className="block text-xs font-semibold mb-1.5">
                    End Date
                  </label>
                  <DatePicker
                    id="termEnd"
                    required
                    value={termEnd}
                    onChange={setTermEnd}
                    placeholder="Select end date"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--krakye-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={termCurrent}
                  onChange={(e) => setTermCurrent(e.target.checked)}
                  className="h-4 w-4 accent-[var(--krakye-purple)]"
                />
                Set as current term
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTermModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTerm}
                  className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {savingTerm ? 'Saving...' : editingTermId ? 'Save Changes' : 'Add Term'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'year'
            ? `Delete "${deleteTarget.year.name}"?`
            : `Delete "${deleteTarget?.term.name ?? ''}"?`
        }
        description={
          deleteTarget?.kind === 'year'
            ? 'This academic year will be permanently removed. Years with linked terms, classes, enrollments, or fees cannot be deleted.'
            : 'This term will be permanently removed. Terms linked to existing assessments, grades, or fees cannot be deleted.'
        }
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      {/* Add Informational Key Date Modal */}
      {eventModalYearId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Flag className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">Add Key Date</h2>
              </div>
              <button
                type="button"
                onClick={() => setEventModalYearId(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Title</label>
                <input
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="e.g. Midterm Exams, School Holiday, Report Card Day"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Category</label>
                <StyledSelect
                  value={eventCategory}
                  onChange={(e) => setEventCategory(e.target.value as AcademicEventCategory)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                >
                  {Object.entries(EVENT_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </StyledSelect>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Start Date</label>
                  <DatePicker
                    required
                    value={eventStart}
                    onChange={setEventStart}
                    placeholder="Start date"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">End Date (Optional)</label>
                  <DatePicker value={eventEnd} onChange={setEventEnd} placeholder="End date" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Notes (Optional)</label>
                <input
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  placeholder="Informational note for staff & parents"
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEventModalYearId(null)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEvent}
                  className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {savingEvent ? 'Saving...' : 'Save Key Date'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Academic Year Overview & Lifecycle Modal */}
      {overviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {overviewTarget.year.name} Overview
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOverviewTarget(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Enrolled Students', value: overviewTarget.data.enrolledCount },
                { label: 'Pending Admissions', value: overviewTarget.data.pendingCount },
                { label: 'Classes', value: overviewTarget.data.classCount },
                { label: 'Terms', value: overviewTarget.data.termCount },
                { label: 'Assessments', value: overviewTarget.data.assessmentCount },
                { label: 'Key Dates', value: overviewTarget.data.eventCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl bg-gray-50 border border-gray-100 p-3"
                >
                  <p className="text-[11px] font-medium text-[var(--krakye-muted)]">{stat.label}</p>
                  <p className="text-lg font-bold text-[var(--krakye-text)] mt-0.5">{stat.value}</p>
                </div>
              ))}
            </div>

            {overviewTarget.data.pendingCount > 0 && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                Note: There are {overviewTarget.data.pendingCount} pending admission(s) in this year.
              </p>
            )}

            {mustPromote && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <p className="font-semibold">
                  {overviewTarget.data.toPromote.total}{' '}
                  {overviewTarget.data.toPromote.total === 1 ? 'pupil has' : 'pupils have'} to be promoted, repeated or
                  graduated before this year can be closed.
                </p>
                <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto">
                  {overviewTarget.data.toPromote.classes.map((cls) => (
                    <li key={cls.classSectionId} className="flex justify-between gap-3">
                      <span>{cls.className}</span>
                      <span>{cls.pupils}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setPromotionOpen(true)}
                  className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--krakye-purple-deep)]"
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  Promote Pupils
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={closingYear || mustPromote}
                onClick={() => void handleUpdateYearLifecycle('archived')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-100 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Archive className="w-3.5 h-3.5" />
                Archive Year
              </button>
              <button
                type="button"
                disabled={closingYear || mustPromote}
                onClick={() => void handleUpdateYearLifecycle('completed')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark Completed
              </button>
            </div>
          </div>
        </div>
      )}

      <PromotionModal
        open={promotionOpen}
        onClose={() => setPromotionOpen(false)}
        yearId={overviewTarget?.year._id}
        onChanged={() => {
          if (overviewTarget) void openOverviewModal(overviewTarget.year);
        }}
      />
    </div>
  );
}
