'use client';

import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DatePicker } from '@/components/date-picker';
import {
  ApiClientError,
  createAcademicEvent,
  deleteAcademicEvent,
  getAcademicEvents,
  getClasses,
  getPerformanceAnalytics,
  getSubjects,
  getTermOverview,
  updateTerm,
  type AcademicEvent,
  type AcademicEventCategory,
  type ClassSection,
  type PerformanceAnalyticsResponse,
  type Subject,
  type TermOverviewResponse,
  type TermStatus,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type WorkspaceTab = 'overview' | 'calendar' | 'performance' | 'settings';

const EVENT_CATEGORY_LABELS: Record<AcademicEventCategory, string> = {
  registration: 'Registration',
  admission: 'Admission',
  assessment: 'Assessment',
  examination: 'Examination',
  vacation: 'Vacation / Break',
  resumption: 'Resumption',
  report_card: 'Report Card',
  event: 'School Event',
};

const EVENT_CATEGORY_BADGE: Record<AcademicEventCategory, string> = {
  registration: 'bg-blue-50 text-blue-700',
  admission: 'bg-indigo-50 text-indigo-700',
  assessment: 'bg-amber-50 text-amber-700',
  examination: 'bg-rose-50 text-rose-700',
  vacation: 'bg-emerald-50 text-emerald-700',
  resumption: 'bg-teal-50 text-teal-700',
  report_card: 'bg-purple-50 text-[var(--krakye-purple)]',
  event: 'bg-gray-100 text-gray-700',
};

const TERM_STATUS_BADGE: Record<TermStatus, string> = {
  upcoming: 'bg-blue-50 text-blue-700',
  active: 'bg-emerald-50 text-emerald-700',
  completed: 'bg-purple-50 text-[var(--krakye-purple)]',
};

const TERM_STATUS_LABELS: Record<TermStatus, string> = {
  upcoming: 'Upcoming',
  active: 'Active',
  completed: 'Completed',
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function toInputDate(iso?: string): string {
  return iso ? iso.slice(0, 10) : '';
}

function getTermProgress(startIso: string, endIso: string): {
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
  if (now > end) return { percent: 100, label: 'Completed' };
  const pct = Math.round(((now - start) / (end - start)) * 100);
  return { percent: pct, label: `${pct}% elapsed` };
}

function resolveTermStatus(term: TermOverviewResponse['term']): TermStatus {
  if (term.status) return term.status;
  if (term.isCurrent) return 'active';
  const now = Date.now();
  const start = new Date(term.startDate).getTime();
  const end = new Date(term.endDate).getTime();
  if (!Number.isNaN(end) && now > end) return 'completed';
  if (!Number.isNaN(start) && now >= start) return 'active';
  return 'upcoming';
}

export default function TermWorkspacePage() {
  const params = useParams<{ termId: string }>();
  const termId = params?.termId ?? '';

  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [overview, setOverview] = useState<TermOverviewResponse | null>(null);
  const [events, setEvents] = useState<AcademicEvent[]>([]);
  const [performance, setPerformance] = useState<PerformanceAnalyticsResponse | null>(null);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Calendar event form
  const [showEventForm, setShowEventForm] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evCategory, setEvCategory] = useState<AcademicEventCategory>('event');
  const [evStartDate, setEvStartDate] = useState('');
  const [evEndDate, setEvEndDate] = useState('');
  const [evDescription, setEvDescription] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);

  // Settings form
  const [termName, setTermName] = useState('');
  const [termSequence, setTermSequence] = useState(1);
  const [termStartDate, setTermStartDate] = useState('');
  const [termEndDate, setTermEndDate] = useState('');
  const [resumptionDate, setResumptionDate] = useState('');
  const [termStatus, setTermStatus] = useState<TermStatus>('upcoming');
  const [termIsCurrent, setTermIsCurrent] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadWorkspace = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !termId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [ov, evRes] = await Promise.all([
        getTermOverview(token, termId),
        getAcademicEvents(token, { termId }),
      ]);
      setOverview(ov);
      setEvents(evRes.events);

      const [perfRes, clsRes, subRes] = await Promise.allSettled([
        getPerformanceAnalytics(token, { termId }),
        getClasses(token, { academicYearId: ov.academicYear._id }),
        getSubjects(token),
      ]);
      if (perfRes.status === 'fulfilled') setPerformance(perfRes.value);
      if (clsRes.status === 'fulfilled') setClasses(clsRes.value.classes);
      if (subRes.status === 'fulfilled') setSubjects(subRes.value.subjects);

      // Sync settings form
      setTermName(ov.term.name);
      setTermSequence(ov.term.sequence);
      setTermStartDate(toInputDate(ov.term.startDate));
      setTermEndDate(toInputDate(ov.term.endDate));
      setResumptionDate(toInputDate(ov.term.resumptionDate));
      setTermStatus(resolveTermStatus(ov.term));
      setTermIsCurrent(ov.term.isCurrent);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load term workspace');
    } finally {
      setLoading(false);
    }
  }, [termId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadWorkspace());
  }, [loadWorkspace]);

  async function handleAddEvent(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !overview || !evTitle.trim() || !evStartDate) return;

    setSavingEvent(true);
    setError(null);
    try {
      const { event } = await createAcademicEvent(token, {
        academicYearId: overview.academicYear._id,
        termId: overview.term._id,
        title: evTitle.trim(),
        category: evCategory,
        startDate: evStartDate,
        ...(evEndDate ? { endDate: evEndDate } : {}),
        ...(evDescription.trim() ? { description: evDescription.trim() } : {}),
      });
      setEvents((prev) =>
        [...prev, event].sort((a, b) => a.startDate.localeCompare(b.startDate)),
      );
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              stats: { ...prev.stats, eventCount: prev.stats.eventCount + 1 },
            }
          : prev,
      );
      setEvTitle('');
      setEvCategory('event');
      setEvStartDate('');
      setEvEndDate('');
      setEvDescription('');
      setShowEventForm(false);
      setNotice('Key date added to term calendar.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to add key date');
    } finally {
      setSavingEvent(false);
    }
  }

  async function handleDeleteEvent(eventId: string) {
    const token = getAccessToken();
    if (!token) return;
    setDeletingEventId(eventId);
    setError(null);
    try {
      await deleteAcademicEvent(token, eventId);
      setEvents((prev) => prev.filter((ev) => ev._id !== eventId));
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              stats: { ...prev.stats, eventCount: Math.max(0, prev.stats.eventCount - 1) },
            }
          : prev,
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete key date');
    } finally {
      setDeletingEventId(null);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !overview) return;

    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      await updateTerm(token, overview.term._id, {
        name: termName.trim(),
        sequence: Number(termSequence),
        startDate: termStartDate,
        endDate: termEndDate,
        resumptionDate: resumptionDate ? resumptionDate : null,
        status: termStatus,
        isCurrent: termIsCurrent,
      });
      await loadWorkspace();
      setNotice('Term settings saved.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update term settings');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleQuickStatus(nextStatus: TermStatus, nextIsCurrent?: boolean) {
    const token = getAccessToken();
    if (!token || !overview) return;
    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      await updateTerm(token, overview.term._id, {
        status: nextStatus,
        ...(nextIsCurrent !== undefined ? { isCurrent: nextIsCurrent } : {}),
      });
      await loadWorkspace();
      setNotice(`Term marked as ${TERM_STATUS_LABELS[nextStatus].toLowerCase()}.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update term status');
    } finally {
      setSavingSettings(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-44 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-white border border-[var(--krakye-border)] animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-8 text-center space-y-4">
        <p className="text-sm text-red-600">{error ?? 'Term not found.'}</p>
        <Link
          href="/dashboard/academics-setup"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Academic Years
        </Link>
      </div>
    );
  }

  const { term, academicYear, stats } = overview;
  const effectiveStatus = resolveTermStatus(term);
  const progress = getTermProgress(term.startDate, term.endDate);

  const workspaceTiles = [
    {
      title: 'Term Calendar',
      subtitle: `${stats.eventCount} key date${stats.eventCount === 1 ? '' : 's'} scheduled`,
      icon: CalendarDays,
      accent: 'bg-purple-50 text-[var(--krakye-purple)]',
      onClick: () => setTab('calendar'),
    },
    {
      title: 'Students & Classes',
      subtitle: `${stats.enrolledStudents} enrolled students`,
      icon: Users,
      accent: 'bg-blue-50 text-blue-600',
      href: `/dashboard/admissions?yearId=${academicYear._id}`,
    },
    {
      title: 'Class Sections',
      subtitle: `${stats.classCount} class${stats.classCount === 1 ? '' : 'es'} in ${academicYear.name}`,
      icon: GraduationCap,
      accent: 'bg-indigo-50 text-indigo-600',
      href: `/dashboard/academics-setup/classes?yearId=${academicYear._id}`,
    },
    {
      title: 'Subjects & Teachers',
      subtitle: `${stats.subjectAssignmentCount} subject assignment${stats.subjectAssignmentCount === 1 ? '' : 's'}`,
      icon: BookOpen,
      accent: 'bg-teal-50 text-teal-600',
      href: `/dashboard/academics-setup/classes?yearId=${academicYear._id}`,
    },
    {
      title: 'Assessments',
      subtitle: `${stats.assessmentCount} assessment${stats.assessmentCount === 1 ? '' : 's'} this term`,
      icon: ClipboardCheck,
      accent: 'bg-amber-50 text-amber-600',
      href: `/dashboard/exams?yearId=${academicYear._id}&termId=${term._id}&tab=assessments`,
    },
    {
      title: 'Examinations',
      subtitle: 'Record and review exam scores',
      icon: FileSpreadsheet,
      accent: 'bg-rose-50 text-rose-600',
      href: `/dashboard/exams?yearId=${academicYear._id}&termId=${term._id}&tab=results`,
    },
    {
      title: 'Report Cards',
      subtitle: 'Preview & review term report cards',
      icon: Award,
      accent: 'bg-violet-50 text-violet-600',
      href: `/dashboard/exams?yearId=${academicYear._id}&termId=${term._id}&tab=report-cards`,
    },
    {
      title: 'Attendance',
      subtitle:
        stats.attendanceRate !== null
          ? `${stats.attendanceRate}% average attendance`
          : 'Track daily class attendance',
      icon: UserCheck,
      accent: 'bg-emerald-50 text-emerald-600',
      href: `/dashboard/attendance?yearId=${academicYear._id}`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-[var(--krakye-muted)]">
          <Link
            href="/dashboard/academics-setup"
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--krakye-purple)] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Academic Years
          </Link>
          <span>/</span>
          <span>{academicYear.name}</span>
          <span>/</span>
          <span className="font-semibold text-[var(--krakye-text)]">{term.name}</span>
        </div>

        <button
          type="button"
          onClick={() => setTab('settings')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--krakye-border)] bg-white text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 transition cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-[var(--krakye-purple)]" />
          Term Settings
        </button>
      </div>

      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white p-6 sm:p-8 shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wider text-purple-200">
                {academicYear.name} Academic Year · Term {term.sequence}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${TERM_STATUS_BADGE[effectiveStatus]}`}
              >
                {TERM_STATUS_LABELS[effectiveStatus]}
              </span>
              {term.isCurrent && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/15 text-white backdrop-blur-xs">
                  <Sparkles className="w-3 h-3" /> Current Term
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{term.name}</h1>

            <div className="flex items-center gap-4 flex-wrap text-sm text-purple-100/90">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-purple-200" />
                {formatDate(term.startDate)} – {formatDate(term.endDate)}
              </span>
              {term.resumptionDate && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-xs font-medium text-purple-100">
                  Resumes {formatDate(term.resumptionDate)}
                </span>
              )}
            </div>
          </div>

          <div className="w-full lg:w-64 bg-white/10 backdrop-blur-xs rounded-2xl p-4 space-y-2 border border-white/15">
            <div className="flex items-center justify-between text-xs text-purple-100">
              <span>Term timeline</span>
              <span className="font-semibold text-white">{progress.percent}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-white transition-all"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <p className="text-[11px] text-purple-200">{progress.label}</p>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Students</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {stats.enrolledStudents}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            Across {stats.classCount} class{stats.classCount === 1 ? '' : 'es'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Teachers</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {stats.activeTeachers}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {stats.subjectCount} school subject{stats.subjectCount === 1 ? '' : 's'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Average Attendance</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {stats.attendanceRate !== null ? `${stats.attendanceRate}%` : '—'}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {stats.attendanceRate !== null ? 'Present & late rate' : 'No records yet'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Assessments & Dates</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {stats.assessmentCount}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {stats.eventCount} calendar event{stats.eventCount === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Workspace Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--krakye-border)] pb-3">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'calendar', label: `Term Calendar (${events.length})` },
            { id: 'performance', label: 'Performance & Reports' },
            { id: 'settings', label: 'Term Settings' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setNotice(null);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              tab === item.id
                ? 'bg-[var(--krakye-purple)] text-white shadow-xs'
                : 'bg-white text-[var(--krakye-muted)] border border-[var(--krakye-border)] hover:text-[var(--krakye-text)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Term Workspace Quick-Links */}
          <div className="xl:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[var(--krakye-text)]">Term Workspace</h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Jump directly into existing modules pre-filtered for {term.name}.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {workspaceTiles.map((tile) => {
                const Icon = tile.icon;
                const inner = (
                  <div className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tile.accent}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--krakye-text)] truncate">
                          {tile.title}
                        </p>
                        <p className="text-xs text-[var(--krakye-muted)] truncate">
                          {tile.subtitle}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)] transition shrink-0" />
                  </div>
                );

                if (tile.href) {
                  return (
                    <Link key={tile.title} href={tile.href}>
                      {inner}
                    </Link>
                  );
                }

                return (
                  <button
                    key={tile.title}
                    type="button"
                    onClick={tile.onClick}
                    className="text-left w-full cursor-pointer"
                  >
                    {inner}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Upcoming Key Dates & Term Snapshot */}
          <div className="space-y-4">
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--krakye-text)]">Term Key Dates</h3>
                <button
                  type="button"
                  onClick={() => {
                    setTab('calendar');
                    setShowEventForm(true);
                  }}
                  className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline cursor-pointer"
                >
                  + Add date
                </button>
              </div>

              {events.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--krakye-border)] p-4 text-center text-xs text-[var(--krakye-muted)]">
                  No key dates added for {term.name} yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {events.slice(0, 5).map((ev) => (
                    <div
                      key={ev._id}
                      className="rounded-xl bg-[var(--krakye-bg)]/60 px-3.5 py-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--krakye-text)] truncate">
                          {ev.title}
                        </p>
                        <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
                          {formatDate(ev.startDate)}
                          {ev.endDate ? ` – ${formatDate(ev.endDate)}` : ''}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${EVENT_CATEGORY_BADGE[ev.category]}`}
                      >
                        {EVENT_CATEGORY_LABELS[ev.category]}
                      </span>
                    </div>
                  ))}
                  {events.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setTab('calendar')}
                      className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline cursor-pointer"
                    >
                      View all {events.length} dates
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--krakye-text)]">Term Readout</h3>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--krakye-muted)]">Academic Year</span>
                  <span className="font-semibold text-[var(--krakye-text)]">
                    {academicYear.name}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--krakye-muted)]">Subject Assignments</span>
                  <span className="font-semibold text-[var(--krakye-text)]">
                    {stats.subjectAssignmentCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--krakye-muted)]">Resumption Date</span>
                  <span className="font-semibold text-[var(--krakye-text)]">
                    {term.resumptionDate ? formatDate(term.resumptionDate) : 'Not set'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TERM CALENDAR */}
      {tab === 'calendar' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">Term Calendar</h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Informational key dates for {term.name} — holidays, mid-term breaks, exams, and
                deadlines.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowEventForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold hover:opacity-95 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showEventForm ? 'Close Form' : 'Add Key Date'}
            </button>
          </div>

          {showEventForm && (
            <form
              onSubmit={handleAddEvent}
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="e.g. Mid-Term Break or End of Term Exams"
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Category
                  </label>
                  <select
                    value={evCategory}
                    onChange={(e) => setEvCategory(e.target.value as AcademicEventCategory)}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  >
                    {(Object.keys(EVENT_CATEGORY_LABELS) as AcademicEventCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {EVENT_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Start Date
                  </label>
                  <DatePicker value={evStartDate} onChange={setEvStartDate} required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    End Date (Optional)
                  </label>
                  <DatePicker value={evEndDate} onChange={setEvEndDate} />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={evDescription}
                    onChange={(e) => setEvDescription(e.target.value)}
                    placeholder="Optional details for staff or future notifications"
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEventForm(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEvent || !evTitle.trim() || !evStartDate}
                  className="px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingEvent ? 'Saving...' : 'Save Key Date'}
                </button>
              </div>
            </form>
          )}

          {events.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center space-y-2">
              <CalendarDays className="w-8 h-8 text-[var(--krakye-muted)] mx-auto" />
              <p className="text-sm font-semibold text-[var(--krakye-text)]">
                No key dates yet for {term.name}
              </p>
              <p className="text-xs text-[var(--krakye-muted)]">
                Add holidays, mid-term breaks, examination windows, or report card dates.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
              {events.map((ev) => (
                <div
                  key={ev._id}
                  className="p-4 flex items-center justify-between gap-4 hover:bg-[var(--krakye-bg)]/40 transition"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-[var(--krakye-text)]">{ev.title}</p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${EVENT_CATEGORY_BADGE[ev.category]}`}
                      >
                        {EVENT_CATEGORY_LABELS[ev.category]}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--krakye-muted)]">
                      {formatDate(ev.startDate)}
                      {ev.endDate ? ` – ${formatDate(ev.endDate)}` : ''}
                      {ev.description ? ` · ${ev.description}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={deletingEventId === ev._id}
                    onClick={() => void handleDeleteEvent(ev._id)}
                    aria-label={`Delete ${ev.title}`}
                    className="p-2 rounded-xl text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: PERFORMANCE */}
      {tab === 'performance' && (
        <div className="space-y-4">
          {!performance || performance.overallAverage === null ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No graded assessment data recorded for {term.name} yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
                <p className="text-xs font-semibold text-[var(--krakye-muted)]">
                  Term Overall Average
                </p>
                <p className="text-3xl font-bold text-[var(--krakye-purple)]">
                  {performance.overallAverage}%
                </p>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Across {performance.totalEntries} assessment entries
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2.5">
                <p className="text-sm font-bold text-[var(--krakye-text)]">
                  Performance by Class
                </p>
                {performance.byClass.map((c) => {
                  const cls = classes.find((x) => x._id === c.id);
                  return (
                    <div key={c.id} className="flex justify-between text-xs">
                      <span className="font-semibold">{cls?.name ?? c.id}</span>
                      <span className="font-bold text-[var(--krakye-purple)]">{c.average}%</span>
                    </div>
                  );
                })}
              </div>
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2.5">
                <p className="text-sm font-bold text-[var(--krakye-text)]">
                  Performance by Subject
                </p>
                {performance.bySubject.map((s) => {
                  const sub = subjects.find((x) => x._id === s.id);
                  return (
                    <div key={s.id} className="flex justify-between text-xs">
                      <span className="font-semibold">{sub?.name ?? s.id}</span>
                      <span className="font-bold text-emerald-600">{s.average}%</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TERM SETTINGS */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-2 rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">Term Configuration</h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Update term dates, resumption date, status, or active term designation.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Term Name
                </label>
                <input
                  type="text"
                  required
                  value={termName}
                  onChange={(e) => setTermName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Sequence
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={termSequence}
                  onChange={(e) => setTermSequence(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Start Date
                </label>
                <DatePicker value={termStartDate} onChange={setTermStartDate} required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  End Date
                </label>
                <DatePicker value={termEndDate} onChange={setTermEndDate} required />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Next Resumption Date (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <DatePicker value={resumptionDate} onChange={setResumptionDate} />
                  </div>
                  {resumptionDate && (
                    <button
                      type="button"
                      onClick={() => setResumptionDate('')}
                      className="text-xs text-[var(--krakye-muted)] hover:text-red-600 px-2 py-1 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Term Status
                </label>
                <select
                  value={termStatus}
                  onChange={(e) => setTermStatus(e.target.value as TermStatus)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[var(--krakye-text)] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={termIsCurrent}
                onChange={(e) => setTermIsCurrent(e.target.checked)}
                className="rounded border-gray-300 text-[var(--krakye-purple)] focus:ring-[var(--krakye-purple)]"
              />
              Set as current active term for the school
            </label>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingSettings ? 'Saving...' : 'Save Term Settings'}
              </button>
            </div>
          </form>

          {/* Lifecycle Quick Actions */}
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-4 h-fit">
            <div>
              <h3 className="text-sm font-bold text-[var(--krakye-text)]">Term Lifecycle</h3>
              <p className="text-xs text-[var(--krakye-muted)] mt-0.5">
                Quickly transition this term&apos;s state.
              </p>
            </div>

            <div className="space-y-2.5">
              {!term.isCurrent && (
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleQuickStatus('active', true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Set as Current Term
                </button>
              )}

              {effectiveStatus !== 'completed' ? (
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleQuickStatus('completed', false)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-50 text-[var(--krakye-purple)] text-xs font-semibold hover:bg-purple-100 transition cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  Close Term (Mark Completed)
                </button>
              ) : (
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleQuickStatus('active')}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 text-amber-700 text-xs font-semibold hover:bg-amber-100 transition cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reopen Term
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
