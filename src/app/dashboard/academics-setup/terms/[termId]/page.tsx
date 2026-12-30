'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronDown,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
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
import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import { DatePicker } from '@/components/date-picker';
import { KpiCard } from '@/components/kpi-card';
import {
  ApiClientError,
  closeTerm,
  createAcademicEvent,
  deleteAcademicEvent,
  getAcademicEvents,
  getClasses,
  getPerformanceAnalytics,
  getSubjects,
  getTermOverview,
  getTermReadiness,
  reopenTerm,
  updateTerm,
  updateTermWriteOverride,
  type AcademicEvent,
  type AcademicEventCategory,
  type ClassSection,
  type PerformanceAnalyticsResponse,
  type Subject,
  type TermReadiness,
  type TermOverviewResponse,
  type TermStatus,
} from '@/lib/api-client';
import { ChoiceChips, Modal, ModalAction, ModalCancel } from '@/components/modal';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';

type WorkspaceTab = 'overview' | 'calendar' | 'performance' | 'settings';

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

const EVENT_CATEGORY_BADGE: Record<AcademicEventCategory, string> = {
  registration: 'bg-blue-50 text-blue-700',
  admission: 'bg-indigo-50 text-indigo-700',
  assessment: 'bg-amber-50 text-amber-700',
  examination: 'bg-rose-50 text-rose-700',
  holiday: 'bg-rose-50 text-rose-700',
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
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, {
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
  const startDate = new Date(startIso).toISOString().slice(0, 10);
  const endDate = new Date(endIso).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  if (today < startDate) return { percent: 0, label: 'Upcoming' };
  if (today > endDate) return { percent: 100, label: 'Date range passed' };
  const pct = Math.min(100, Math.round(((now - start) / (end - start)) * 100));
  return { percent: pct, label: `${pct}% elapsed` };
}

function resolveTermStatus(
  term: TermOverviewResponse['term'],
): Exclude<TermStatus, 'completed'> {
  if (term.status && term.status !== 'completed') return term.status;
  if (term.isCurrent || Date.now() >= new Date(term.startDate).getTime()) return 'active';
  return 'upcoming';
}

function getCompletionPercent(completed: number, total: number): number {
  return total === 0 ? 100 : Math.round((completed / total) * 100);
}

interface BarChartDatum {
  id: string;
  label: string;
  value: number;
  href: string;
}

function HorizontalBarChart({
  title,
  items,
  color,
}: {
  title: string;
  items: BarChartDatum[];
  color: 'purple' | 'green' | 'blue';
}) {
  const width = 720;
  const left = 170;
  const right = 54;
  const top = 14;
  const rowHeight = 38;
  const axisHeight = 34;
  const plotWidth = width - left - right;
  const height = top + items.length * rowHeight + axisHeight;
  const fill = {
    purple: '#7B2FF7',
    green: '#10B981',
    blue: '#2563EB',
  }[color];

  return (
    <div className="overflow-x-auto">
      <svg
        role="group"
        aria-label={`${title}, horizontal bar chart from 0 to 100 percent`}
        viewBox={`0 0 ${width} ${height}`}
        className="min-w-[620px] w-full h-auto"
      >
        <title>{title}</title>
        {[0, 25, 50, 75, 100].map((tick) => {
          const x = left + (plotWidth * tick) / 100;
          return (
            <g key={tick}>
              <line
                x1={x}
                x2={x}
                y1={top - 4}
                y2={top + items.length * rowHeight}
                stroke="#E5E7EB"
                strokeDasharray={tick === 0 ? undefined : '3 4'}
              />
              <text
                x={x}
                y={top + items.length * rowHeight + 20}
                textAnchor="middle"
                fill="#6B7280"
                fontSize="11"
              >
                {tick}%
              </text>
            </g>
          );
        })}
        {items.map((item, index) => {
          const y = top + index * rowHeight;
          const value = Math.min(100, Math.max(0, item.value));
          const barWidth = (plotWidth * value) / 100;
          return (
            <a
              key={item.id}
              href={item.href}
              aria-label={`View ${item.label}: ${value}%`}
              className="cursor-pointer"
            >
              <title>{`${item.label}: ${value}%`}</title>
              <text
                x={left - 12}
                y={y + 17}
                textAnchor="end"
                fill="#374151"
                fontSize="12"
                fontWeight="600"
              >
                {item.label.length > 22 ? `${item.label.slice(0, 21)}…` : item.label}
              </text>
              <rect
                x={left}
                y={y + 4}
                width={plotWidth}
                height={18}
                rx={5}
                fill="#F3F4F6"
              />
              <rect
                x={left}
                y={y + 4}
                width={barWidth}
                height={18}
                rx={5}
                fill={fill}
              />
              <text
                x={left + plotWidth + 8}
                y={y + 18}
                fill="#111827"
                fontSize="11"
                fontWeight="700"
              >
                {value}%
              </text>
            </a>
          );
        })}
      </svg>
    </div>
  );
}

export default function TermWorkspacePage() {
  const params = useParams<{ termId: string }>();
  const termId = params?.termId ?? '';

  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [overview, setOverview] = useState<TermOverviewResponse | null>(null);
  const [readiness, setReadiness] = useState<TermReadiness | null>(null);
  /** A school day with no register, being marked as a day with no school. */
  const [noSchoolDate, setNoSchoolDate] = useState<string | null>(null);
  const [markingNoSchool, setMarkingNoSchool] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [events, setEvents] = useState<AcademicEvent[]>([]);
  const [performance, setPerformance] = useState<PerformanceAnalyticsResponse | null>(null);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
  const [termStatus, setTermStatus] = useState<Exclude<TermStatus, 'completed'>>('upcoming');
  const [termIsCurrent, setTermIsCurrent] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [showReopenForm, setShowReopenForm] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [showWriteOverrideForm, setShowWriteOverrideForm] = useState(false);
  const [writeOverrideReason, setWriteOverrideReason] = useState('');

  useEffect(() => {
    const updateVisibility = () => setShowBackToTop(window.scrollY > 500);
    updateVisibility();
    window.addEventListener('scroll', updateVisibility, { passive: true });
    return () => window.removeEventListener('scroll', updateVisibility);
  }, []);

  const loadWorkspace = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !termId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [ov, evRes, readinessRes] = await Promise.all([
        getTermOverview(token, termId),
        getAcademicEvents(token, { termId }),
        getTermReadiness(token, termId),
      ]);
      setOverview(ov);
      setEvents(evRes.events);
      setReadiness(readinessRes.readiness);
      setSelectedClassId((current) =>
        readinessRes.readiness.classes.some((classroom) => classroom.classSectionId === current)
          ? current
          : null,
      );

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
      setTermStatus(
        ov.term.status === 'completed'
          ? 'active'
          : resolveTermStatus(ov.term),
      );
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

  /** Records a day with no school (a holiday), so no register is expected that day. */
  async function markNoSchool(date: string) {
    const token = getAccessToken();
    if (!token || !overview) return;
    setMarkingNoSchool(true);
    try {
      const { event } = await createAcademicEvent(token, {
        academicYearId: overview.academicYear._id,
        termId: overview.term._id,
        title: 'No School',
        category: 'holiday',
        startDate: date,
      });
      setEvents((prev) => [...prev, event].sort((a, b) => a.startDate.localeCompare(b.startDate)));
      setReadiness((await getTermReadiness(token, overview.term._id)).readiness);
      setNoSchoolDate(null);
      toast.success('Marked as a day with no school.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Could not mark the day.');
    } finally {
      setMarkingNoSchool(false);
    }
  }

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
      setReadiness((await getTermReadiness(token, overview.term._id)).readiness);
      toast.success('Key date added to term calendar.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to add key date');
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
      if (overview) {
        setReadiness((await getTermReadiness(token, overview.term._id)).readiness);
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete key date');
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
      toast.success('Term settings saved.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update term settings');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleQuickStatus(
    nextStatus: Exclude<TermStatus, 'completed'>,
    nextIsCurrent?: boolean,
  ) {
    const token = getAccessToken();
    if (!token || !overview) return;
    setSavingSettings(true);
    setError(null);
    try {
      await updateTerm(token, overview.term._id, {
        status: nextStatus,
        ...(nextIsCurrent !== undefined ? { isCurrent: nextIsCurrent } : {}),
      });
      await loadWorkspace();
      toast.success(`Term marked as ${TERM_STATUS_LABELS[nextStatus].toLowerCase()}.`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update term status');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCloseTerm() {
      const token = getAccessToken();
      if (!token || !overview || !readiness?.canClose) return;
      setSavingSettings(true);
      setError(null);
      try {
        await closeTerm(token, overview.term._id);
        await loadWorkspace();
        toast.success('Term closed. The lifecycle action has been recorded.');
      } catch (err) {
        toast.error(err instanceof ApiClientError ? err.message : 'Failed to close term');
        if (err instanceof ApiClientError && err.details && typeof err.details === 'object') {
          const details = err.details as { readiness?: TermReadiness };
          if (details.readiness) setReadiness(details.readiness);
        }
      } finally {
        setSavingSettings(false);
      }
    }

  async function handleReopenTerm(e: FormEvent) {
      e.preventDefault();
      const token = getAccessToken();
      if (!token || !overview || !reopenReason.trim()) return;
      setSavingSettings(true);
      setError(null);
      try {
        await reopenTerm(token, overview.term._id, reopenReason.trim());
        setReopenReason('');
        setShowReopenForm(false);
        await loadWorkspace();
        toast.success('Term reopened for an audited admin correction window.');
      } catch (err) {
        toast.error(err instanceof ApiClientError ? err.message : 'Failed to reopen term');
      } finally {
        setSavingSettings(false);
      }
  }

  async function handleWriteOverride(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !overview || !writeOverrideReason.trim()) return;

    const enabled = !overview.termAccess.adminOverrideActive;
    setSavingSettings(true);
    setError(null);
    try {
      await updateTermWriteOverride(token, overview.term._id, {
        enabled,
        reason: writeOverrideReason.trim(),
      });
      setWriteOverrideReason('');
      setShowWriteOverrideForm(false);
      await loadWorkspace();
      toast.success(
        enabled
          ? 'Audited admin-only academic record override enabled.'
          : 'Audited admin-only academic record override disabled.',
      );
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update the write override');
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
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Academic Years
        </Link>
      </div>
    );
  }

  const { term, academicYear, stats } = overview;
  const effectiveStatus = term.status ?? resolveTermStatus(term);
  const progress = getTermProgress(term.startDate, term.endDate);
  const selectedClass = readiness?.classes.find(
    (classroom) => classroom.classSectionId === selectedClassId,
  );
  const { termAccess } = overview;
  const correctionWindow = termAccess.adminOverrideActive;
  const termHasNotStarted = termAccess.dateState === 'upcoming';
  const termStudentCount = readiness?.classes.reduce(
    (total, classroom) => total + classroom.enrolledStudents,
    0,
  ) ?? 0;
  const termClassCount = readiness?.classes.length ?? 0;
  const termSubjectCount = readiness?.summary.subjectCount ?? 0;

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
      subtitle: `${termStudentCount} enrolled students across ${termClassCount} classes participating this term`,
      icon: Users,
      accent: 'bg-blue-50 text-blue-600',
      href: `/dashboard/admissions?yearId=${academicYear._id}`,
    },
    {
      title: 'Class Sections',
      subtitle: `${termClassCount} class${termClassCount === 1 ? '' : 'es'} participating this term`,
      icon: GraduationCap,
      accent: 'bg-indigo-50 text-indigo-600',
      href: `/dashboard/academics-setup/classes?yearId=${academicYear._id}`,
    },
    {
      title: 'Subjects & Teachers',
      subtitle: `${termSubjectCount} subject${termSubjectCount === 1 ? '' : 's'} in term readiness`,
      icon: BookOpen,
      accent: 'bg-teal-50 text-teal-600',
      href: `/dashboard/academics-setup/classes?yearId=${academicYear._id}`,
    },
    {
      title: 'Assessments',
      subtitle: termHasNotStarted
        ? 'View assessments linked to this term'
        : `${stats.assessmentCount} assessment${stats.assessmentCount === 1 ? '' : 's'} this term`,
      icon: ClipboardCheck,
      accent: 'bg-amber-50 text-amber-600',
      href: `/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&tab=assessments`,
    },
    {
      title: 'Examinations',
      subtitle: 'Record and review exam scores',
      icon: FileSpreadsheet,
      accent: 'bg-rose-50 text-rose-600',
      href: `/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&tab=results`,
    },
    {
      title: 'Report Cards',
      subtitle: 'Preview & review term report cards',
      icon: Award,
      accent: 'bg-violet-50 text-violet-600',
      href: `/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&tab=report-cards`,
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
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--krakye-border)] bg-white text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 transition cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-[var(--krakye-purple)]" />
          Term Settings
        </button>
      </div>

      {/* Hero Banner */}
      <div className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white p-6 sm:p-8 shadow-sm">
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

  <BrandBannerIllustration />
</div>

      {/* Alerts */}
      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {termHasNotStarted ? (
        <p role="status" className="text-xs text-[var(--krakye-muted)]">
          This term has not started.
        </p>
      ) : termAccess.writeLocked && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex items-start gap-3"
        >
          <Lock className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {effectiveStatus === 'completed'
                ? 'This term is closed.'
                : termAccess.dateState === 'upcoming'
                  ? 'This term has not started yet.'
                  : 'Academic records are in an admin correction window.'}
            </p>
            <p className="mt-1 text-xs text-amber-800">
              {correctionWindow
                ? 'The audited override is active for school administrators only. Assessment or grade changes reset affected class approvals and report release.'
                : 'Attendance, assessments, grades, sign-offs, and report release are read-only. Calendar, timetable, fee planning, and payment workflows remain available.'}
            </p>
            <p className="mt-1 text-[11px] text-amber-800">
              School-local date: {termAccess.schoolLocalDate} ({termAccess.timeZone}).
              {termAccess.dateState === 'ended' ? ` Its last day was ${formatDate(term.endDate)}.` : ''}
            </p>
          </div>
          {!correctionWindow && (
            <button
              type="button"
              onClick={() => setTab('settings')}
              className="shrink-0 rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              Review access
            </button>
          )}
        </div>
      )}

      {/* Term-scoped KPI cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          label={termHasNotStarted ? 'Assessments for term' : 'Assessments graded'}
          value={
            termHasNotStarted
              ? stats.assessmentCount
              : readiness
                ? `${readiness.summary.assessmentsWithCompleteGrades}/${readiness.summary.assessmentCount}`
                : '—'
          }
          icon={<ClipboardCheck />}
          accent="purple"
          href={`/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&tab=assessments`}
          description={
            termHasNotStarted
              ? 'Linked to this term'
              : 'Fully graded assessments for this term'
          }
          className="min-w-0"
        />
        <KpiCard
          label="Term attendance"
          value={
            termHasNotStarted
              ? '—'
              : stats.attendanceRate !== null
                ? `${stats.attendanceRate}%`
                : '—'
          }
          icon={<UserCheck />}
          accent="blue"
          description={
            termHasNotStarted
              ? 'Attendance records for this term'
              : 'Present and late rate for this term'
          }
          className="min-w-0"
        />
        <KpiCard
          label="Reports released"
          value={
            termHasNotStarted
              ? '—'
              : readiness
                ? `${readiness.summary.reportsReleased}/${readiness.summary.reportsExpected}`
                : '—'
          }
          icon={<Award />}
          accent="green"
          description={
            termHasNotStarted
              ? 'Term report releases'
              : 'Term reports released to families'
          }
          className="min-w-0"
        />
        <KpiCard
          label="Calendar events"
          value={stats.eventCount}
          icon={<CalendarDays />}
          accent="amber"
          description={`Scheduled for ${term.name}`}
          className="min-w-0"
        />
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
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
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
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Term completion readiness
                </h2>
                <p className="text-xs text-[var(--krakye-muted)] mt-1">
                  Review assessments, sign-offs, report release, and attendance before closing.
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  termHasNotStarted
                    ? 'bg-blue-50 text-blue-700'
                    : effectiveStatus === 'completed'
                    ? 'bg-purple-50 text-[var(--krakye-purple)]'
                    : readiness?.canClose
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                }`}
              >
                {termHasNotStarted
                  ? 'Not started'
                  : effectiveStatus === 'completed'
                  ? 'Closed'
                  : readiness?.canClose
                    ? 'Ready to close'
                    : `${readiness?.blockers.length ?? 0} items need attention`}
              </span>
            </div>

            {correctionWindow && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800">
                An audited admin correction override is active. Any assessment or grade change
                resets the affected class&apos;s approvals and report release.
              </div>
            )}

            {termHasNotStarted ? null : readiness && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                  {[
                    {
                      label: 'Classes complete',
                      value: `${readiness.summary.completedClasses}/${readiness.summary.classCount}`,
                      percent: getCompletionPercent(
                        readiness.summary.completedClasses,
                        readiness.summary.classCount,
                      ),
                    },
                    {
                      label: 'Subjects complete',
                      value: `${readiness.summary.completedSubjects}/${readiness.summary.subjectCount}`,
                      percent: getCompletionPercent(
                        readiness.summary.completedSubjects,
                        readiness.summary.subjectCount,
                      ),
                    },
                    {
                      label: 'Assessments graded',
                      value: `${readiness.summary.assessmentsWithCompleteGrades}/${readiness.summary.assessmentCount}`,
                      percent: getCompletionPercent(
                        readiness.summary.assessmentsWithCompleteGrades,
                        readiness.summary.assessmentCount,
                      ),
                    },
                    {
                      label: 'Daily roll-call',
                      value: `${readiness.summary.dailyAttendance.completeDays}/${readiness.summary.dailyAttendance.expectedDays}`,
                      percent: getCompletionPercent(
                        readiness.summary.dailyAttendance.completeDays,
                        readiness.summary.dailyAttendance.expectedDays,
                      ),
                    },
                    {
                      label: 'Scheduled periods',
                      value: `${readiness.summary.periodAttendance.completePeriods}/${readiness.summary.periodAttendance.expectedPeriods}`,
                      percent: getCompletionPercent(
                        readiness.summary.periodAttendance.completePeriods,
                        readiness.summary.periodAttendance.expectedPeriods,
                      ),
                    },
                    {
                      label: 'Reports released',
                      value: `${readiness.summary.reportsReleased}/${readiness.summary.reportsExpected}`,
                      percent: getCompletionPercent(
                        readiness.summary.reportsReleased,
                        readiness.summary.reportsExpected,
                      ),
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)]/50 p-3"
                    >
                      <p className="text-[11px] font-medium text-[var(--krakye-muted)]">
                        {item.label}
                      </p>
                      <p className="mt-1 text-sm font-bold text-[var(--krakye-text)]">{item.value}</p>
                      <div className="mt-2 h-1.5 rounded-full bg-gray-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--krakye-purple)] transition-all"
                          style={{ width: `${item.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {readiness.classes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--krakye-border)] p-5 text-center text-xs text-[var(--krakye-muted)]">
                    No classes with enrolled students need term completion review. Empty class
                    sections do not block closure.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[var(--krakye-border)]">
                    <table className="min-w-full text-left text-xs">
                      <thead className="bg-[var(--krakye-bg)] text-[var(--krakye-muted)]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Class</th>
                          <th className="px-4 py-3 font-semibold">Subjects</th>
                          <th className="px-4 py-3 font-semibold">Assessments graded</th>
                          <th className="px-4 py-3 font-semibold">Attendance</th>
                          <th className="px-4 py-3 font-semibold">Report</th>
                          <th className="px-4 py-3 font-semibold">Readiness</th>
                          <th className="px-4 py-3" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--krakye-border)]">
                        {readiness.classes.map((classroom) => {
                          const assessmentCount = classroom.subjects.reduce(
                            (total, subject) => total + subject.assessmentCount,
                            0,
                          );
                          const gradedAssessmentCount = classroom.subjects.reduce(
                            (total, subject) => total + subject.assessmentsWithCompleteGrades,
                            0,
                          );
                          const isSelected = selectedClassId === classroom.classSectionId;
                          return (
                            <Fragment key={classroom.classSectionId}>
                            <tr
                              className={isSelected ? 'bg-purple-50/60' : 'hover:bg-gray-50'}
                            >
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  aria-expanded={isSelected}
                                  onClick={() =>
                                    setSelectedClassId(
                                      isSelected ? null : classroom.classSectionId,
                                    )
                                  }
                                  className="text-left cursor-pointer"
                                >
                                  <span className="block font-bold text-[var(--krakye-text)]">
                                    {classroom.className}
                                  </span>
                                  <span className="text-[11px] text-[var(--krakye-muted)]">
                                    {classroom.enrolledStudents} enrolled
                                  </span>
                                </button>
                              </td>
                              <td className="px-4 py-3 min-w-64">
                                <div className="flex flex-wrap gap-1">
                                  {classroom.subjects.length === 0 ? (
                                    <span className="text-amber-700">No subjects assigned</span>
                                  ) : (
                                    classroom.subjects.map((subject) => (
                                      <span
                                        key={subject.subjectId}
                                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                                          subject.complete
                                            ? 'bg-emerald-50 text-emerald-700'
                                            : 'bg-amber-50 text-amber-800'
                                        }`}
                                      >
                                        {subject.subjectCode || subject.subjectName}
                                      </span>
                                    ))
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap font-semibold text-[var(--krakye-text)]">
                                {gradedAssessmentCount}/{assessmentCount}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-[var(--krakye-text)]">
                                Daily {classroom.dailyAttendance.completeDays}/
                                {classroom.dailyAttendance.expectedDays}
                                <span className="block text-[11px] text-[var(--krakye-muted)]">
                                  Periods {classroom.periodAttendance.completePeriods}/
                                  {classroom.periodAttendance.expectedPeriods}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={
                                    classroom.reportReleased
                                      ? 'text-emerald-700 font-semibold'
                                      : 'text-amber-700 font-semibold'
                                  }
                                >
                                  {classroom.reportReleased ? 'Released' : 'Not released'}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold ${
                                    classroom.complete ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {classroom.complete ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Lock className="w-3.5 h-3.5" />
                                  )}
                                  {classroom.complete ? 'Complete' : `${classroom.blockers.length} pending`}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedClassId(
                                      isSelected ? null : classroom.classSectionId,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 text-[var(--krakye-purple)] font-semibold cursor-pointer"
                                >
                                  Details
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 transition-transform ${
                                      isSelected ? 'rotate-180' : ''
                                    }`}
                                  />
                                </button>
                              </td>
                            </tr>
                            {isSelected && selectedClass ? (
                              <tr>
                                <td colSpan={7} className="bg-purple-50/30 px-3 py-3">
                        <div className="rounded-xl border border-[var(--krakye-border)] overflow-hidden">
                          <div className="flex items-center justify-between gap-3 flex-wrap bg-[var(--krakye-bg)]/60 px-4 py-3">
                            <div>
                              <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                                {selectedClass.className} completion details
                              </h3>
                              <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
                                Daily attendance {selectedClass.dailyAttendance.completeDays}/
                                {selectedClass.dailyAttendance.expectedDays} days · Scheduled attendance{' '}
                                {selectedClass.periodAttendance.completePeriods}/
                                {selectedClass.periodAttendance.expectedPeriods} periods
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&classId=${selectedClass.classSectionId}&tab=assessments`}
                                className="rounded-full border border-[var(--krakye-border)] bg-white px-3 py-2 text-[11px] font-semibold text-[var(--krakye-purple)]"
                              >
                                View assessments
                              </Link>
                              <Link
                                href={`/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&classId=${selectedClass.classSectionId}&tab=sign-offs`}
                                className="rounded-full border border-[var(--krakye-border)] bg-white px-3 py-2 text-[11px] font-semibold text-[var(--krakye-purple)]"
                              >
                                Review sign-offs
                              </Link>
                            </div>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="min-w-full text-left text-xs">
                              <thead className="text-[var(--krakye-muted)]">
                                <tr>
                                  <th className="px-4 py-3 font-semibold">Subject</th>
                                  <th className="px-4 py-3 font-semibold">Assessments graded</th>
                                  <th className="px-4 py-3 font-semibold">Grade entries</th>
                                  <th className="px-4 py-3 font-semibold">Weights</th>
                                  <th className="px-4 py-3 font-semibold">Teacher sign-off</th>
                                  <th className="px-4 py-3 font-semibold">Class review</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--krakye-border)]">
                                {selectedClass.subjects.map((subject) => (
                                  <tr key={subject.subjectId}>
                                    <td className="px-4 py-3 font-semibold text-[var(--krakye-text)]">
                                      {subject.subjectName}
                                      {subject.subjectCode ? (
                                        <span className="ml-1.5 text-[10px] font-medium text-[var(--krakye-muted)]">
                                          {subject.subjectCode}
                                        </span>
                                      ) : null}
                                      {!subject.teacherAssigned && (
                                        <span className="block text-[10px] font-medium text-amber-700">
                                          Teacher unassigned
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-4 py-3">
                                      {subject.assessmentsWithCompleteGrades}/{subject.assessmentCount}
                                    </td>
                                    <td className="px-4 py-3">
                                      {subject.recordedGrades}/{subject.expectedGrades}
                                    </td>
                                    <td className="px-4 py-3">
                                      {subject.weightsComplete ? '100% complete' : 'Incomplete'}
                                    </td>
                                    <td className="px-4 py-3">
                                      {subject.teacherSignedOff ? 'Signed off' : 'Pending'}
                                    </td>
                                    <td className="px-4 py-3">
                                      {subject.classTeacherReviewed ? 'Reviewed' : 'Pending'}
                                    </td>
                                  </tr>
                                ))}
                                {selectedClass.subjects.length === 0 && (
                                  <tr>
                                    <td
                                      colSpan={6}
                                      className="px-4 py-5 text-center text-amber-700"
                                    >
                                      Assign subjects to this class before term completion.
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                          {selectedClass.dailyAttendance.missingDates.length > 0 && (
                            <div className="border-t border-[var(--krakye-border)] px-5 py-3 space-y-2">
                              <p className="text-[11px] font-semibold text-[var(--krakye-text)]">
                                School days without a full register
                              </p>
                              <ul className="space-y-1.5">
                                {selectedClass.dailyAttendance.missingDates.map((date) => (
                                  <li key={date} className="flex flex-wrap items-center gap-2 text-[11px]">
                                    <span className="w-36 font-semibold text-[var(--krakye-text)]">
                                      {new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', {
                                        weekday: 'short',
                                        day: 'numeric',
                                        month: 'short',
                                        year: 'numeric',
                                      })}
                                    </span>
                                    <Link
                                      href={`/dashboard/attendance?classId=${selectedClass.classSectionId}&date=${date}`}
                                      className="rounded-full border border-[var(--krakye-border)] bg-white px-3 py-1 font-semibold text-[var(--krakye-purple)] hover:border-[var(--krakye-purple)]/50"
                                    >
                                      Take Attendance
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => setNoSchoolDate(date)}
                                      className="rounded-full border border-[var(--krakye-border)] bg-white px-3 py-1 font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/50 cursor-pointer"
                                    >
                                      There Was No School
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {selectedClass.blockers.length > 0 && (
                            <ul className="border-t border-[var(--krakye-border)] bg-amber-50/60 px-5 py-3 space-y-1">
                              {selectedClass.blockers.map((blocker) => (
                                <li key={blocker} className="text-[11px] text-amber-800">
                                  {blocker}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                                </td>
                              </tr>
                            ) : null}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <Modal
                  open={Boolean(noSchoolDate)}
                  onClose={() => setNoSchoolDate(null)}
                  busy={markingNoSchool}
                  title="There Was No School?"
                  subtitle={
                    noSchoolDate
                      ? new Date(`${noSchoolDate}T00:00:00`).toLocaleDateString('en-GB', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })
                      : undefined
                  }
                  footer={
                    <>
                      <ModalCancel onClick={() => setNoSchoolDate(null)} disabled={markingNoSchool} />
                      <ModalAction
                        disabled={markingNoSchool}
                        onClick={() => noSchoolDate && void markNoSchool(noSchoolDate)}
                      >
                        {markingNoSchool ? 'Saving...' : 'Mark as No School'}
                      </ModalAction>
                    </>
                  }
                >
                  <p className="text-sm text-[var(--krakye-text)]">
                    This adds a holiday to the term calendar for the whole school, so no register is
                    expected that day in any class. If school did open, take the attendance instead.
                  </p>
                </Modal>

                {effectiveStatus !== 'completed' && readiness.blockers.length > 0 && (
                  <details className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3">
                    <summary className="cursor-pointer text-xs font-semibold text-amber-800">
                      View all {readiness.blockers.length} items preventing closure
                    </summary>
                    <ul className="mt-3 space-y-1.5">
                      {readiness.blockers.map((blocker) => (
                        <li key={blocker} className="text-[11px] text-amber-800">
                          {blocker}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                {effectiveStatus === 'completed' ? (
                  <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                          Term closed
                        </h3>
                        <p className="text-xs text-[var(--krakye-muted)] mt-0.5">
                          Reopening requires an admin reason, records an audit event, and enables
                          school-admin-only corrections without making this the school&apos;s current term.
                        </p>
                      </div>
                        <button
                          type="button"
                          disabled={savingSettings}
                          onClick={() => setShowReopenForm(true)}
                          className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          Reopen Term
                        </button>
                    </div>
                    <Modal
                      open={showReopenForm}
                      onClose={() => {
                        setShowReopenForm(false);
                        setReopenReason('');
                      }}
                      busy={savingSettings}
                      onSubmit={handleReopenTerm}
                      icon={RotateCcw}
                      title={`Reopen ${term.name}`}
                      subtitle="This is recorded in the audit log and allows admin-only corrections."
                      footer={
                        <>
                          <ModalCancel
                            onClick={() => {
                              setShowReopenForm(false);
                              setReopenReason('');
                            }}
                            disabled={savingSettings}
                          />
                          <ModalAction disabled={savingSettings || !reopenReason.trim()}>
                            {savingSettings ? 'Reopening...' : 'Reopen Term'}
                          </ModalAction>
                        </>
                      }
                    >
                      <label htmlFor="reopen-reason" className="mb-1 block text-xs font-semibold text-[var(--krakye-text)]">
                        Reason for reopening
                      </label>
                      <textarea
                        id="reopen-reason"
                        required
                        autoFocus
                        maxLength={500}
                        rows={3}
                        value={reopenReason}
                        onChange={(event) => setReopenReason(event.target.value)}
                        placeholder="e.g. Correcting Basic 6A's Science scores"
                        className="w-full rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-2 text-sm"
                      />
                    </Modal>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3 flex-wrap rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)]/40 p-4">
                    <p className="text-xs text-[var(--krakye-muted)]">
                      {readiness.canClose
                        ? 'All required term work is complete.'
                        : `${readiness.blockers.length} completion items remain. Resolve them before closure.`}
                    </p>
                    <button
                      type="button"
                      disabled={savingSettings || !readiness.canClose}
                      onClick={() => void handleCloseTerm()}
                      className="inline-flex items-center gap-2 rounded-full bg-[var(--krakye-purple)] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      <Lock className="w-4 h-4" />
                      {savingSettings ? 'Closing...' : 'Close Term'}
                    </button>
                  </div>
                )}
              </>
            )}

            {term.lifecycleEvents && term.lifecycleEvents.length > 0 && (
              <div className="border-t border-[var(--krakye-border)] pt-4">
                <h3 className="text-xs font-bold text-[var(--krakye-text)] mb-2">
                  Term lifecycle history
                </h3>
                <div className="space-y-2">
                  {[...term.lifecycleEvents].reverse().map((event, index) => (
                    <div
                      key={`${event.action}-${event.occurredAt}-${index}`}
                      className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[11px] text-[var(--krakye-muted)]"
                    >
                      <span className="font-semibold text-[var(--krakye-text)] capitalize">
                        {event.action}
                      </span>
                      <span>{formatDate(event.occurredAt)}</span>
                      <span>by admin {event.actorUserId.slice(-6)}</span>
                      {event.reason && <span>· {event.reason}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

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
                  <span className="text-[var(--krakye-muted)]">Subjects in this term</span>
                  <span className="font-semibold text-[var(--krakye-text)]">
                    {termSubjectCount}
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
              onClick={() => setShowEventForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold hover:opacity-95 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Key Date
            </button>
          </div>

          <Modal
            open={showEventForm}
            onClose={() => setShowEventForm(false)}
            busy={savingEvent}
            onSubmit={handleAddEvent}
            icon={CalendarDays}
            title={`Add a key date to ${term.name}`}
            subtitle="Holidays, mid-term breaks, exams and deadlines."
            footer={
              <>
                <ModalCancel onClick={() => setShowEventForm(false)} disabled={savingEvent} />
                <ModalAction disabled={savingEvent || !evTitle.trim() || !evStartDate}>
                  {savingEvent ? 'Saving...' : 'Save Key Date'}
                </ModalAction>
              </>
            }
          >
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">Title</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="e.g. Mid-Term Break or End of Term Exams"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
              </div>
              <ChoiceChips
                label="Category"
                value={evCategory}
                onChange={setEvCategory}
                options={(Object.keys(EVENT_CATEGORY_LABELS) as AcademicEventCategory[]).map((cat) => ({
                  value: cat,
                  label: EVENT_CATEGORY_LABELS[cat],
                }))}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">Start Date</label>
                  <DatePicker value={evStartDate} onChange={setEvStartDate} required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">End Date (Optional)</label>
                  <DatePicker value={evEndDate} onChange={setEvEndDate} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">Notes (Optional)</label>
                <textarea
                  rows={3}
                  value={evDescription}
                  onChange={(e) => setEvDescription(e.target.value)}
                  placeholder="Optional details for staff"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
              </div>
            </div>
          </Modal>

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
                    className="p-2 rounded-full text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer shrink-0"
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
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 sm:p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-[var(--krakye-purple)] flex items-center justify-center shrink-0">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Academic performance
                </h2>
                <p className="text-xs text-[var(--krakye-muted)] mt-1">
                  Weighted term averages by class and subject, from subjects that are fully graded.
                </p>
              </div>
            </div>

            {!performance || performance.overallAverage === null ? (
              <div className="rounded-xl border border-dashed border-[var(--krakye-border)] p-8 text-center">
                <p className="text-sm font-semibold text-[var(--krakye-text)]">
                  No graded assessment data yet
                </p>
                <p className="text-xs text-[var(--krakye-muted)] mt-1">
                  Class and subject performance charts will appear as scores are entered.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      label: 'Overall average',
                      value: `${performance.overallAverage}%`,
                      note: 'Weighted subject results',
                    },
                    {
                      label: 'Grade entries',
                      value: String(performance.totalEntries),
                      note: 'Scores recorded this term',
                    },
                    {
                      label: 'Classes with scores',
                      value: String(performance.byClass.length),
                      note: `of ${readiness?.summary.classCount ?? classes.length} classes`,
                    },
                    {
                      label: 'Subjects with scores',
                      value: String(performance.bySubject.length),
                      note: 'Across this term',
                    },
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)]/50 p-4"
                    >
                      <p className="text-[11px] font-medium text-[var(--krakye-muted)]">
                        {metric.label}
                      </p>
                      <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
                        {metric.value}
                      </p>
                      <p className="text-[11px] text-[var(--krakye-muted)] mt-1">{metric.note}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {[
                    {
                      title: 'Average by class',
                      description: 'Select a class to open its term results.',
                      items: performance.byClass.map((item) => {
                        const classroom = classes.find((entry) => entry._id === item.id);
                        const readyClass = readiness?.classes.find(
                          (entry) => entry.classSectionId === item.id,
                        );
                        return {
                          ...item,
                          label: readyClass?.className ?? classroom?.name ?? 'Class',
                          value: item.average,
                          href: `/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&classId=${item.id}&tab=results`,
                        };
                      }),
                      color: 'purple' as const,
                    },
                    {
                      title: 'Average by subject',
                      description: 'Compare weighted results across subjects.',
                      items: performance.bySubject.map((item) => {
                        const subject = subjects.find((entry) => entry._id === item.id);
                        return {
                          ...item,
                          label: subject?.code || subject?.name || 'Subject',
                          value: item.average,
                          href: `/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&tab=results`,
                        };
                      }),
                      color: 'green' as const,
                    },
                  ].map((chart) => (
                    <div
                      key={chart.title}
                      className="rounded-xl border border-[var(--krakye-border)] p-5 space-y-4"
                    >
                      <div>
                        <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                          {chart.title}
                        </h3>
                        <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
                          {chart.description}
                        </p>
                      </div>
                      {chart.items.length === 0 ? (
                        <p className="text-xs text-[var(--krakye-muted)]">
                          No results available for this grouping.
                        </p>
                      ) : (
                        <HorizontalBarChart
                          title={chart.title}
                          items={chart.items}
                          color={chart.color}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[var(--krakye-text)]">
                    Reports & sign-off progress
                  </h2>
                  <p className="text-xs text-[var(--krakye-muted)] mt-1">
                    Track each class from subject review through report card release.
                  </p>
                </div>
              </div>
              <Link
                href={`/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&tab=report-cards`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--krakye-border)] px-3 py-2 text-xs font-semibold text-[var(--krakye-purple)] hover:bg-purple-50"
              >
                Open report cards <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {readiness ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      label: 'Reports released',
                      value: `${readiness.summary.reportsReleased}/${readiness.summary.reportsExpected}`,
                      percent: getCompletionPercent(
                        readiness.summary.reportsReleased,
                        readiness.summary.reportsExpected,
                      ),
                    },
                    {
                      label: 'Administrator approvals',
                      value: `${readiness.classes.filter((item) => item.adminApproved).length}/${readiness.classes.length}`,
                      percent: getCompletionPercent(
                        readiness.classes.filter((item) => item.adminApproved).length,
                        readiness.classes.length,
                      ),
                    },
                    {
                      label: 'Class-teacher reviews',
                      value: `${readiness.classes.filter((item) => item.classTeacherReviewed).length}/${readiness.classes.length}`,
                      percent: getCompletionPercent(
                        readiness.classes.filter((item) => item.classTeacherReviewed).length,
                        readiness.classes.length,
                      ),
                    },
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-xl border border-[var(--krakye-border)] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-[var(--krakye-muted)]">
                          {metric.label}
                        </p>
                        <span className="text-sm font-bold text-[var(--krakye-text)]">
                          {metric.value}
                        </span>
                      </div>
                      <div className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all"
                          style={{ width: `${metric.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {readiness.classes.length > 0 && (
                  <div className="rounded-xl border border-[var(--krakye-border)] p-5 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                        Report workflow by class
                      </h3>
                      <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
                        Each bar combines subject reviews, class-teacher review, admin approval,
                        and report release.
                      </p>
                    </div>
                    <HorizontalBarChart
                      title="Report workflow completion by class"
                      color="blue"
                      items={readiness.classes.map((classroom) => {
                        const subjectsReviewed = classroom.subjects.length > 0
                          && classroom.subjects.every(
                            (subject) => subject.teacherSignedOff && subject.classTeacherReviewed,
                          );
                        const completedStages = [
                          subjectsReviewed,
                          classroom.classTeacherReviewed,
                          classroom.adminApproved,
                          classroom.reportReleased,
                        ].filter(Boolean).length;
                        return {
                          id: classroom.classSectionId,
                          label: classroom.className,
                          value: completedStages * 25,
                          href: `/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&classId=${classroom.classSectionId}&tab=report-cards`,
                        };
                      })}
                    />
                  </div>
                )}

                {readiness.classes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--krakye-border)] p-6 text-center">
                    <p className="text-sm font-semibold text-[var(--krakye-text)]">
                      No enrolled classes require reports
                    </p>
                    <p className="text-xs text-[var(--krakye-muted)] mt-1">
                      Empty class sections are excluded from term reporting.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[var(--krakye-border)]">
                    <table className="min-w-full text-left text-xs">
                      <thead className="bg-[var(--krakye-bg)] text-[var(--krakye-muted)]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Class</th>
                          <th className="px-4 py-3 font-semibold">Subject reviews</th>
                          <th className="px-4 py-3 font-semibold">Class teacher</th>
                          <th className="px-4 py-3 font-semibold">Admin approval</th>
                          <th className="px-4 py-3 font-semibold">Report</th>
                          <th className="px-4 py-3" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--krakye-border)]">
                        {readiness.classes.map((classroom) => {
                          const reviewedSubjects = classroom.subjects.filter(
                            (subject) => subject.teacherSignedOff && subject.classTeacherReviewed,
                          ).length;
                          return (
                            <tr key={classroom.classSectionId} className="hover:bg-gray-50">
                              <td className="px-4 py-3 font-semibold text-[var(--krakye-text)]">
                                {classroom.className}
                              </td>
                              <td className="px-4 py-3">
                                {reviewedSubjects}/{classroom.subjects.length}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={
                                    classroom.classTeacherReviewed
                                      ? 'font-semibold text-emerald-700'
                                      : 'font-semibold text-amber-700'
                                  }
                                >
                                  {classroom.classTeacherReviewed ? 'Reviewed' : 'Pending'}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={
                                    classroom.adminApproved
                                      ? 'font-semibold text-emerald-700'
                                      : 'font-semibold text-amber-700'
                                  }
                                >
                                  {classroom.adminApproved ? 'Approved' : 'Pending'}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={
                                    classroom.reportReleased
                                      ? 'inline-flex items-center gap-1 font-semibold text-emerald-700'
                                      : 'inline-flex items-center gap-1 font-semibold text-amber-700'
                                  }
                                >
                                  {classroom.reportReleased ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Lock className="w-3.5 h-3.5" />
                                  )}
                                  {classroom.reportReleased ? 'Released' : 'Not released'}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <Link
                                  href={`/dashboard/assessment?yearId=${academicYear._id}&termId=${term._id}&classId=${classroom.classSectionId}&tab=report-cards`}
                                  className="font-semibold text-[var(--krakye-purple)] hover:underline"
                                >
                                  View
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--krakye-border)] p-6 text-center text-xs text-[var(--krakye-muted)]">
                Report readiness is unavailable right now. Reload the term workspace to try again.
              </div>
            )}
          </section>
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
                <StyledSelect
                  value={termStatus}
                  disabled={effectiveStatus === 'completed'}
                  onChange={(e) =>
                    setTermStatus(e.target.value as Exclude<TermStatus, 'completed'>)
                  }
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="active">Active</option>
                </StyledSelect>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[var(--krakye-text)] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={termIsCurrent}
                disabled={effectiveStatus === 'completed'}
                onChange={(e) => setTermIsCurrent(e.target.checked)}
                className="rounded border-gray-300 text-[var(--krakye-purple)] focus:ring-[var(--krakye-purple)]"
              />
              Set as current active term for the school
            </label>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings || effectiveStatus === 'completed'}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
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
                Term closure and reopening are managed from the completion readiness checklist.
              </p>
            </div>

            <div className="space-y-2.5">
              {!term.isCurrent && effectiveStatus !== 'completed' && (
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleQuickStatus('active', true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100 transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Set as Current Term
                </button>
              )}
              {effectiveStatus === 'completed' && (
                <p className="text-xs text-[var(--krakye-muted)]">
                  Reopen this term from the Overview tab and provide an audit reason.
                </p>
              )}
            </div>
          </div>
          <div className="lg:col-span-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                Academic record write access
              </h3>
              <p className="text-xs text-[var(--krakye-muted)] mt-1">
                Term dates control attendance, assessments, grades, sign-offs, and report release.
                Exceptions are audited and admin-only.
              </p>
            </div>

            <div className="rounded-xl bg-[var(--krakye-bg)]/60 px-3 py-2.5 text-xs text-[var(--krakye-text)]">
              {termAccess.adminOverrideActive
                ? 'Audited admin-only override is active.'
                : termAccess.writeLocked
                  ? 'Academic records are currently locked.'
                  : 'Academic records are writable during the scheduled term dates.'}
            </div>

            {termAccess.writeLocked ? (
              <button
                type="button"
                disabled={savingSettings}
                onClick={() => setShowWriteOverrideForm(true)}
                className={`w-full rounded-full px-4 py-2.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                  termAccess.adminOverrideActive
                    ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'bg-[var(--krakye-purple)] text-white hover:opacity-95'
                }`}
              >
                {termAccess.adminOverrideActive ? 'Disable Admin Override' : 'Enable Admin Override'}
              </button>
            ) : null}

            <Modal
              open={showWriteOverrideForm}
              onClose={() => {
                setShowWriteOverrideForm(false);
                setWriteOverrideReason('');
              }}
              busy={savingSettings}
              onSubmit={handleWriteOverride}
              title={termAccess.adminOverrideActive ? 'Disable admin override' : 'Enable admin override'}
              subtitle="Admin-only changes to locked academic records. This is recorded in the audit log."
              footer={
                <>
                  <ModalCancel
                    onClick={() => {
                      setShowWriteOverrideForm(false);
                      setWriteOverrideReason('');
                    }}
                    disabled={savingSettings}
                  />
                  <ModalAction disabled={savingSettings || !writeOverrideReason.trim()}>
                    {savingSettings ? 'Saving...' : termAccess.adminOverrideActive ? 'Disable Override' : 'Enable Override'}
                  </ModalAction>
                </>
              }
            >
              <label htmlFor="write-override-reason" className="mb-1 block text-xs font-semibold text-[var(--krakye-text)]">
                {termAccess.adminOverrideActive ? 'Reason for disabling' : 'Reason for enabling'}
              </label>
              <textarea
                id="write-override-reason"
                required
                autoFocus
                maxLength={500}
                rows={3}
                value={writeOverrideReason}
                onChange={(event) => setWriteOverrideReason(event.target.value)}
                className="w-full rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-2 text-sm"
                placeholder="Describe the academic record correction"
              />
            </Modal>

            {term.writeOverrideEvents && term.writeOverrideEvents.length > 0 && (
              <div className="space-y-2 border-t border-[var(--krakye-border)] pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--krakye-muted)]">
                  Override audit history
                </p>
                {term.writeOverrideEvents.slice(-3).reverse().map((event, index) => (
                  <div
                    key={`${event.occurredAt}-${index}`}
                    className="rounded-lg border border-[var(--krakye-border)] px-3 py-2"
                  >
                    <p className="text-xs font-semibold text-[var(--krakye-text)]">
                      {event.action === 'enabled' ? 'Enabled' : 'Disabled'} · {formatDate(event.occurredAt)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--krakye-muted)]">{event.reason}</p>
                    <p className="mt-0.5 text-[10px] text-[var(--krakye-muted)]">
                      Admin user ID: {event.actorUserId}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          title="Back to top"
          className="fixed bottom-[164px] right-5 md:bottom-[92px] md:right-6 z-50 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--krakye-purple)] text-white shadow-lg transition hover:scale-105 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--krakye-purple)] cursor-pointer"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
