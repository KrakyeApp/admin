'use client';

import { StyledSelect } from '@/components/styled-select';


import {
  AlertCircle,
  CalendarCheck,
  CalendarOff,
  Check,
  Loader2,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { DatePicker, getTodayYmd } from '@/components/date-picker';
import { TimePicker } from '@/components/time-picker';
import { KpiCard } from '@/components/kpi-card';
import {
  createAcademicEvent,
  getAcademicYears,
  getAcademicEvents,
  getClassAttendance,
  getClassRoster,
  getClasses,
  getMembers,
  getTeacherAttendance,
  getTerms,
  markClassAttendance,
  markTeacherAttendance,
  type AcademicYear,
  type AttendanceSession,
  type AttendanceStatus,
  type AcademicEvent,
  type ClassRosterItem,
  type ClassSection,
  type SchoolMember,
  type StudentAttendanceRecord,
  type TeacherAttendanceRecord,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { Loader } from '@/components/loader';
import { toast } from '@/lib/toast';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { LoadingCap } from '@/components/loading-states';


const STATUS_OPTIONS: {
  value: AttendanceStatus;
  label: string;
  activeClass: string;
  dotClass: string;
}[] = [
  {
    value: 'present',
    label: 'Present',
    activeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  {
    value: 'absent',
    label: 'Absent',
    activeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  {
    value: 'late',
    label: 'Late',
    activeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  {
    value: 'excused',
    label: 'Excused',
    activeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-500',
  },
];

const SESSION_OPTIONS: { value: AttendanceSession; label: string }[] = [
  { value: 'daily', label: 'Full Day' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
];

/** Today on this computer's calendar (not UTC, which is a different day near midnight east of Greenwich). */
function todayString() {
  return getTodayYmd();
}

function formatNoticeDate(value: string) {
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export interface AttendanceFilterContextProps {
  /**
   * Shows one class only (the class page's Attendance tab): the class filter is hidden and, as
   * each year has its own class records, the class with this name and grade is picked per year.
   */
  fixedClass?: { name: string; gradeLevelId?: string };
  /** The class page's own year and term filters. Elsewhere the top bar's selector is used. */
  periodFilters?: {
    years: AcademicYear[];
    selectedYearId: string;
    onSelectYear: (yearId: string) => void;
    yearTerms: Term[];
    selectedTermId: string;
    onSelectTerm: (termId: string) => void;
  };
  academicYear: AcademicYear | undefined;
  selectedTerm: Term | undefined;
  /** The term in session opens on today; any other opens on all of its records. */
  isCurrentTerm?: boolean;
  /** Opens on this class and date (from a link such as the class page's "Mark attendance"). */
  initialClassId?: string;
  initialDate?: string;
}

/** Attendance records listed before "Show More": a whole term can be thousands of rows. */
const RECORDS_STEP = 100;

/**
 * The day on screen. Changing term keeps a day that falls in the new term (e.g. one a link opened);
 * otherwise it goes back to today, or to every day for a term that isn't the current one.
 */
function useAttendanceDate(term: Term | undefined, isCurrentTerm: boolean, initialDate?: string) {
  const openingDate = isCurrentTerm || !term ? todayString() : '';
  const [date, setDate] = useState(initialDate ?? openingDate);
  const [dateTermId, setDateTermId] = useState(term?._id);
  if (term?._id !== dateTermId) {
    setDateTermId(term?._id);
    const inTerm =
      Boolean(date && term) && date >= term!.startDate.slice(0, 10) && date <= term!.endDate.slice(0, 10);
    if (!inTerm) setDate(openingDate);
  }
  useEffect(() => {
    if (initialDate) void Promise.resolve().then(() => setDate(initialDate));
  }, [initialDate]);
  // Another term's days stop at its last one, or today if it is still going.
  const today = todayString();
  const termEnd = term?.endDate.slice(0, 10);
  return {
    date,
    setDate,
    minDate: term?.startDate.slice(0, 10),
    maxDate: !isCurrentTerm && termEnd && termEnd < today ? termEnd : today,
  };
}

function ShowMoreRecords({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <div className="flex items-center justify-center gap-3 border-t border-gray-100 px-5 py-3 text-xs text-[var(--krakye-muted)]">
      Showing {shown} of {total}
      <button
        type="button"
        onClick={onMore}
        className="rounded-full border border-[var(--krakye-border)] bg-white px-3 py-1 font-semibold text-[var(--krakye-purple)] hover:border-[var(--krakye-purple)]/50 cursor-pointer"
      >
        Show More
      </button>
    </div>
  );
}

type AttendanceCounts = {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  /** Set when `total` is everyone who should be marked: how many have no mark yet. */
  unmarked?: number;
};

function AttendanceKpiRow({
  summary,
  totalLabel,
  contextLabel,
}: {
  summary: AttendanceCounts;
  totalLabel: string;
  contextLabel: string;
}) {
  const rate =
    summary.total > 0
      ? Math.round(((summary.present + summary.late) / summary.total) * 100)
      : 0;
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      <KpiCard
        label={totalLabel}
        value={summary.total}
        icon={<Users />}
        description={summary.unmarked !== undefined ? `${summary.unmarked} unmarked · ${contextLabel}` : contextLabel}
        className="min-w-0"
      />
      <KpiCard
        label="Attendance rate"
        value={summary.total > 0 ? `${rate}%` : '—'}
        icon={<CalendarCheck />}
        accent="blue"
        description={`${summary.present + summary.late} attended`}
        className="min-w-0"
      />
      <KpiCard
        label="Present / Late"
        value={summary.present + summary.late}
        icon={<Check />}
        accent="green"
        description={`${summary.present} present · ${summary.late} late`}
        className="min-w-0"
      />
      <KpiCard
        label="Absent / Excused"
        value={summary.absent + summary.excused}
        icon={<AlertCircle />}
        accent="amber"
        description={`${summary.absent} absent · ${summary.excused} excused`}
        className="min-w-0"
      />
    </div>
  );
}

interface TrendPoint {
  key: string;
  label: string;
  attended: number;
  total: number;
  rate: number;
}

function buildAttendanceTrendSeries(
  records: Array<{ date: string; status: AttendanceStatus }>,
): TrendPoint[] {
  if (records.length === 0) return [];
  const sorted = [...records].sort((a, b) =>
    a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)),
  );
  const buckets = new Map<string, { key: string; label: string; attended: number; total: number }>();

  for (const rec of sorted) {
    const ymd = rec.date.slice(0, 10);
    const label = new Date(`${ymd}T00:00:00`).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    const current = buckets.get(ymd) ?? { key: ymd, label, attended: 0, total: 0 };
    current.total += 1;
    if (rec.status === 'present' || rec.status === 'late') {
      current.attended += 1;
    }
    buckets.set(ymd, current);
  }

  return Array.from(buckets.values()).map((b) => ({
    ...b,
    rate: b.total > 0 ? Math.round((b.attended / b.total) * 100) : 0,
  }));
}

function AttendanceDonutPanel({
  summary,
  trendSeries,
  subjectLabel,
}: {
  summary: AttendanceCounts;
  trendSeries: TrendPoint[];
  subjectLabel: string;
}) {
  const [hoveredKey, setHoveredKey] = useState<AttendanceStatus | 'unmarked' | null>(null);
  const [hoveredRateIndex, setHoveredRateIndex] = useState<number | null>(null);
  const total = summary.total;
  const attendanceRate =
    total > 0 ? Math.round(((summary.present + summary.late) / total) * 100) : 0;

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const segments: Array<{
    key: AttendanceStatus | 'unmarked';
    label: string;
    count: number;
    color: string;
    dotClass: string;
    baseWidth: number;
  }> = [
    {
      key: 'present',
      label: 'Present',
      count: summary.present,
      color: '#7C3AED',
      dotClass: 'bg-[#7C3AED]',
      baseWidth: 26,
    },
    {
      key: 'late',
      label: 'Late',
      count: summary.late,
      color: '#F5A623',
      dotClass: 'bg-[#F5A623]',
      baseWidth: 22,
    },
    {
      key: 'absent',
      label: 'Absent',
      count: summary.absent,
      color: '#F43F5E',
      dotClass: 'bg-rose-500',
      baseWidth: 20,
    },
    {
      key: 'excused',
      label: 'Excused',
      count: summary.excused,
      color: '#CBD5E1',
      dotClass: 'bg-slate-300',
      baseWidth: 16,
    },
    // Only when the total is everyone who should be marked (a teacher roll call for one day).
    ...(summary.unmarked !== undefined
      ? [{
          key: 'unmarked' as const,
          label: 'Unmarked',
          count: summary.unmarked,
          color: '#E5E7EB',
          dotClass: 'bg-gray-200 border border-gray-300',
          baseWidth: 14,
        }]
      : []),
  ];

  let accumulatedDash = 0;
  const arcs = segments.map((seg) => {
    const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
    const dash = total > 0 ? (seg.count / total) * circumference : 0;
    const offset = -accumulatedDash;
    accumulatedDash += dash;
    return { ...seg, pct, dash, offset };
  });

  const focusedArc = hoveredKey ? arcs.find((a) => a.key === hoveredKey) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      <div className="lg:col-span-4 rounded-3xl bg-[var(--krakye-surface)] border border-[var(--krakye-border)]/70 shadow-sm p-5 flex flex-col justify-between">
        <div>
          <h3 className="text-sm font-bold text-[var(--krakye-text)]">Attendance Breakdown</h3>
          <p className="text-[11px] text-[var(--krakye-muted)]">
            Hover a segment to inspect {subjectLabel}
          </p>
        </div>

        <div className="relative flex items-center justify-center my-3">
          <svg className="w-36 h-36 -rotate-90 overflow-visible" viewBox="0 0 160 160">
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke="#F3F4F6"
              strokeWidth="18"
            />
            {arcs.map((arc) => {
              if (arc.dash <= 0) return null;
              const isActive = hoveredKey === arc.key;
              const isDimmed = hoveredKey !== null && hoveredKey !== arc.key;
              return (
                <circle
                  key={arc.key}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth={isActive ? arc.baseWidth + 5 : arc.baseWidth}
                  strokeDasharray={`${arc.dash} ${circumference}`}
                  strokeDashoffset={arc.offset}
                  strokeLinecap="butt"
                  opacity={isDimmed ? 0.35 : 1}
                  className="cursor-pointer transition-all duration-200"
                  onMouseEnter={() => setHoveredKey(arc.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                />
              );
            })}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            {focusedArc ? (
              <>
                <span className="text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                  {focusedArc.count}
                </span>
                <span className="text-[11px] font-semibold text-[var(--krakye-muted)]">
                  {focusedArc.label} ({focusedArc.pct}%)
                </span>
              </>
            ) : (
              <>
                <span className="text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                  {total > 0 ? `${attendanceRate}%` : '—'}
                </span>
                <span className="text-[11px] text-[var(--krakye-muted)]">
                  {total} {subjectLabel}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          {arcs.map((arc) => (
            <div
              key={arc.key}
              onMouseEnter={() => setHoveredKey(arc.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className="flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-lg bg-gray-50/70 hover:bg-gray-100 text-[11px] transition cursor-default"
            >
              <span className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${arc.dotClass}`} />
                <span className="text-[var(--krakye-muted)]">{arc.label}</span>
              </span>
              <span className="font-bold text-[var(--krakye-text)] tabular-nums">
                {arc.count}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 rounded-3xl bg-[var(--krakye-surface)] border border-[var(--krakye-border)]/70 shadow-sm p-5 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--krakye-text)]">
              Attendance Rate Over Days
            </h3>
            <p className="text-[11px] text-[var(--krakye-muted)]">
              {hoveredRateIndex !== null && trendSeries[hoveredRateIndex]
                ? `${trendSeries[hoveredRateIndex].label}: ${trendSeries[hoveredRateIndex].rate}% (${trendSeries[hoveredRateIndex].attended}/${trendSeries[hoveredRateIndex].total} attended)`
                : 'Daily attendance rate across recorded sessions'}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold tabular-nums">
            Rate: {total > 0 ? `${attendanceRate}%` : '—'}
          </span>
        </div>

        {trendSeries.length === 0 ? (
          <div className="flex-1 min-h-[170px] flex items-center justify-center rounded-2xl bg-gray-50/70 border border-dashed border-[var(--krakye-border)] text-xs text-[var(--krakye-muted)]">
            No saved attendance records yet for this period.
          </div>
        ) : (() => {
          const chartW = 560;
          const chartH = 180;
          const padL = 36;
          const padR = 16;
          const padT = 14;
          const padB = 28;
          const plotW = chartW - padL - padR;
          const plotH = chartH - padT - padB;
          const n = trendSeries.length;

          const coords = trendSeries.map((pt, i) => {
            const x = n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
            const y = padT + (1 - pt.rate / 100) * plotH;
            return { ...pt, x, y };
          });

          const linePath = coords
            .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
            .join(' ');
          const areaPath =
            coords.length > 1
              ? `${linePath} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`
              : '';

          const labelStep = Math.max(1, Math.ceil(n / 7));

          return (
            <div className="w-full">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-44 overflow-visible">
                <defs>
                  <linearGradient id="attPageRateArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {[0, 50, 100].map((tick) => {
                  const y = padT + (1 - tick / 100) * plotH;
                  return (
                    <g key={tick}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        stroke="#E5E7EB"
                        strokeWidth="1"
                        strokeDasharray={tick === 0 ? undefined : '3 4'}
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-gray-400 text-[10px]"
                      >
                        {tick}%
                      </text>
                    </g>
                  );
                })}

                {areaPath && <path d={areaPath} fill="url(#attPageRateArea)" />}

                {coords.length > 1 && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#7C3AED"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {coords.map((c, idx) => {
                  const isHovered = hoveredRateIndex === idx;
                  const showLabel = idx === 0 || idx === n - 1 || idx % labelStep === 0;
                  return (
                    <g key={c.key}>
                      {showLabel && (
                        <text
                          x={c.x}
                          y={chartH - 6}
                          textAnchor="middle"
                          className="fill-gray-500 text-[10px]"
                        >
                          {c.label}
                        </text>
                      )}
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={isHovered ? 6 : 4}
                        fill={isHovered ? '#7C3AED' : '#FFFFFF'}
                        stroke="#7C3AED"
                        strokeWidth="2.5"
                        className="cursor-pointer transition-all"
                        onMouseEnter={() => setHoveredRateIndex(idx)}
                        onMouseLeave={() => setHoveredRateIndex(null)}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          );
        })()}

        <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[11px] text-[var(--krakye-muted)]">
          <span>Present + Late count toward daily attendance rate</span>
          <span className="font-semibold text-[var(--krakye-text)] tabular-nums">
            {summary.present + summary.late} of {total} attended
          </span>
        </div>
      </div>
    </div>
  );
}

function useAttendanceHoliday(academicYear: AcademicYear | undefined, date: string) {
  const academicYearId = academicYear?._id ?? '';
  const [eventsResult, setEventsResult] = useState<{
    academicYearId: string;
    events: AcademicEvent[];
  } | null>(null);
  const [eventFailure, setEventFailure] = useState<{
    academicYearId: string;
    message: string;
  } | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    if (!token || !academicYearId) return;
    getAcademicEvents(token, academicYearId)
      .then(({ events: academicEvents }) => {
        if (!cancelled) {
          setEventsResult({ academicYearId, events: academicEvents });
          setEventFailure(null);
        }
      })
      .catch((eventError: Error) => {
        if (!cancelled) setEventFailure({ academicYearId, message: eventError.message });
      });

    return () => {
      cancelled = true;
    };
  }, [academicYearId]);

  const events = eventsResult?.academicYearId === academicYearId ? eventsResult.events : [];
  const error = eventFailure?.academicYearId === academicYearId ? eventFailure.message : null;
  const loadingEvents = Boolean(
    academicYearId &&
    eventsResult?.academicYearId !== academicYearId &&
    eventFailure?.academicYearId !== academicYearId,
  );
  const holiday = events.find((event) => {
    const endDate = event.endDate ?? event.startDate;
    return (
      (event.category === 'holiday' || event.category === 'vacation') &&
      event.startDate <= date &&
      date <= endDate
    );
  }) ?? null;
  const dateIsInYear = academicYear
    ? date >= academicYear.startDate.slice(0, 10) && date <= academicYear.endDate.slice(0, 10)
    : false;

  const confirmMarkHoliday = async () => {
    const token = getAccessToken();
    if (!token || !academicYear || holiday || !dateIsInYear || creating || loadingEvents || error) return;

    setCreating(true);
    try {
      const { event } = await createAcademicEvent(token, {
        academicYearId: academicYear._id,
        title: 'School Holiday',
        category: 'holiday',
        startDate: date,
        description: 'Attendance is not required on this day.',
      });
      const currentEvents =
        eventsResult?.academicYearId === academicYearId ? eventsResult.events : [];
      setEventsResult({
        academicYearId,
        events: [...currentEvents, event].sort((left, right) => left.startDate.localeCompare(right.startDate)),
      });
      setEventFailure(null);
      setConfirmOpen(false);
    } catch (eventError) {
      setEventFailure({
        academicYearId,
        message: eventError instanceof Error ? eventError.message : 'Could not mark this date as a holiday.',
      });
      setConfirmOpen(false);
    } finally {
      setCreating(false);
    }
  };

  return {
    holiday,
    loadingEvents,
    creating,
    error,
    dateIsInYear,
    confirmOpen,
    openConfirm: () => setConfirmOpen(true),
    closeConfirm: () => setConfirmOpen(false),
    confirmMarkHoliday,
  };
}

// ─── Student Attendance Tab ───────────────────────────────────────────────────

interface StudentRow {
  studentId: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  photoUrl?: string;
  status: AttendanceStatus;
  remarks: string;
}

interface StudentHistoryRow {
  id: string;
  studentNumber: string;
  firstName: string;
  lastName: string;
  className: string;
  date: string;
  status: AttendanceStatus;
  remarks: string;
}

export function StudentAttendanceTab({
  fixedClass,
  periodFilters,
  academicYear,
  selectedTerm,
  isCurrentTerm = true,
  initialClassId,
  initialDate,
}: AttendanceFilterContextProps) {
  const academicYearId = academicYear?._id ?? '';
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('all');
  const { date, setDate, minDate, maxDate } = useAttendanceDate(selectedTerm, isCurrentTerm, initialDate);
  const [shownRecords, setShownRecords] = useState(RECORDS_STEP);
  /** Only the latest request may fill the screen: the term can change while one is loading. */
  const rosterRequest = useRef(0);
  const trendRequest = useRef(0);
  const [session, setSession] = useState<AttendanceSession>('daily');
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [historyRows, setHistoryRows] = useState<StudentHistoryRow[]>([]);
  const [savedSummary, setSavedSummary] = useState({
    total: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
  });
  const [trendRecords, setTrendRecords] = useState<Array<{ date: string; status: AttendanceStatus }>>([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    holiday,
    loadingEvents,
    creating: creatingHoliday,
    error: holidayError,
    dateIsInYear,
    confirmOpen: holidayConfirmOpen,
    openConfirm: openHolidayConfirm,
    closeConfirm: closeHolidayConfirm,
    confirmMarkHoliday,
  } = useAttendanceHoliday(academicYear, date);

  // Registers are for today or earlier: a day that hasn't happened can't be marked.
  const isMarkable = selectedClassId !== 'all' && Boolean(date) && date <= todayString();

  const periodRange = useMemo(() => {
    if (selectedTerm) {
      return {
        from: selectedTerm.startDate.slice(0, 10),
        to: selectedTerm.endDate.slice(0, 10),
      };
    }
    if (academicYear) {
      return {
        from: academicYear.startDate.slice(0, 10),
        to: academicYear.endDate.slice(0, 10),
      };
    }
    return undefined;
  }, [selectedTerm, academicYear]);

  const filterRange = useMemo(() => {
    if (date) return undefined;
    return periodRange;
  }, [date, periodRange]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !academicYearId) {
      Promise.resolve().then(() => {
        setClasses([]);
        setSelectedClassId('all');
        setLoadingClasses(false);
      });
      return;
    }
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setLoadingClasses(true);
      getClasses(token, { academicYearId })
        .then(({ classes: cls }) => {
          if (cancelled) return;
          if (fixedClass) {
            const match =
              cls.find((c) => c.name === fixedClass.name && (!fixedClass.gradeLevelId || c.gradeLevelId === fixedClass.gradeLevelId))
              ?? cls.find((c) => c.name === fixedClass.name);
            setClasses(match ? [match] : []);
            setSelectedClassId(match ? match._id : 'all');
            return;
          }
          setClasses(cls);
          setSelectedClassId(initialClassId && cls.some((c) => c._id === initialClassId) ? initialClassId : 'all');
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => {
          if (!cancelled) setLoadingClasses(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [academicYearId, fixedClass, initialClassId]);

  const loadRoster = useCallback(async () => {
    const request = ++rosterRequest.current;
    const token = getAccessToken();
    if (!token) return;
    if (selectedClassId === 'all' && classes.length === 0) {
      setRows([]);
      setHistoryRows([]);
      setSavedSummary({ total: 0, present: 0, absent: 0, late: 0, excused: 0 });
      setLoadingRoster(false);
      return;
    }

    const isLatest = () => request === rosterRequest.current;
    setLoadingRoster(true);
    setShownRecords(RECORDS_STEP);
    setError(null);
    try {
      if (isMarkable) {
        const [rosterRes, attendanceRes] = await Promise.allSettled([
          getClassRoster(token, selectedClassId),
          getClassAttendance(token, selectedClassId, date, session),
        ]);

        if (!isLatest()) return;
        const roster: ClassRosterItem[] =
          rosterRes.status === 'fulfilled' ? rosterRes.value.roster : [];
        const existingRecords: StudentAttendanceRecord[] =
          attendanceRes.status === 'fulfilled' ? attendanceRes.value.records : [];

        const getRecordStudentId = (r: StudentAttendanceRecord) =>
          typeof r.studentId === 'string' ? r.studentId : r.studentId._id;
        const recordMap = new Map(existingRecords.map((r) => [getRecordStudentId(r), r]));

        const counts = { total: existingRecords.length, present: 0, absent: 0, late: 0, excused: 0 };
        for (const r of existingRecords) {
          if (r.status in counts) counts[r.status as keyof typeof counts]++;
        }
        setSavedSummary(counts);

        setHistoryRows([]);
        setRows(
          roster.map((item) => {
            const existing = recordMap.get(item.student._id);
            return {
              studentId: item.student._id,
              studentNumber: item.student.studentNumber,
              firstName: item.student.firstName,
              lastName: item.student.lastName,
              photoUrl: item.student.photoUrl,
              status: existing?.status ?? 'present',
              remarks: existing?.remarks ?? '',
            };
          }),
        );
      } else {
        const targetClasses =
          selectedClassId === 'all'
            ? classes
            : classes.filter((c) => c._id === selectedClassId);

        const results = await Promise.allSettled(
          targetClasses.map(async (cls) => {
            const res = await getClassAttendance(
              token,
              cls._id,
              date || undefined,
              session,
              date ? undefined : filterRange,
            );
            return { cls, records: res.records };
          }),
        );

        if (!isLatest()) return;
        const combined: StudentHistoryRow[] = [];
        for (const result of results) {
          if (result.status !== 'fulfilled') continue;
          const { cls, records } = result.value;
          for (const rec of records) {
            const st = typeof rec.studentId === 'object' ? rec.studentId : null;
            combined.push({
              id: rec._id,
              studentNumber: st?.studentNumber ?? '—',
              firstName: st?.firstName ?? 'Student',
              lastName: st?.lastName ?? '',
              className: cls.name,
              date: rec.date.slice(0, 10),
              status: rec.status,
              remarks: rec.remarks ?? '',
            });
          }
        }
        combined.sort((a, b) => {
          const dateDiff = b.date.localeCompare(a.date);
          if (dateDiff !== 0) return dateDiff;
          return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
        });

        const counts = { total: combined.length, present: 0, absent: 0, late: 0, excused: 0 };
        for (const r of combined) {
          if (r.status in counts) counts[r.status as keyof typeof counts]++;
        }
        setSavedSummary(counts);
        setRows([]);
        setHistoryRows(combined);
      }
    } catch (e) {
      if (isLatest()) setError(e instanceof Error ? e.message : 'Failed to load attendance');
    } finally {
      if (isLatest()) setLoadingRoster(false);
    }
  }, [selectedClassId, classes, date, session, isMarkable, filterRange]);

  const loadTrend = useCallback(async () => {
    const request = ++trendRequest.current;
    const token = getAccessToken();
    if (!token || classes.length === 0) {
      setTrendRecords([]);
      return;
    }
    const targetClasses =
      selectedClassId === 'all'
        ? classes
        : classes.filter((c) => c._id === selectedClassId);
    if (targetClasses.length === 0) {
      setTrendRecords([]);
      return;
    }
    try {
      const results = await Promise.allSettled(
        targetClasses.map((cls) =>
          getClassAttendance(token, cls._id, undefined, session, periodRange),
        ),
      );
      if (request !== trendRequest.current) return;
      const all: Array<{ date: string; status: AttendanceStatus }> = [];
      for (const r of results) {
        if (r.status === 'fulfilled') {
          for (const rec of r.value.records) {
            all.push({ date: rec.date, status: rec.status });
          }
        }
      }
      setTrendRecords(all);
    } catch {
      setTrendRecords([]);
    }
  }, [classes, selectedClassId, session, periodRange]);

  useEffect(() => {
    void Promise.resolve().then(() => loadRoster());
  }, [loadRoster]);

  useEffect(() => {
    void Promise.resolve().then(() => loadTrend());
  }, [loadTrend]);

  const setAllStatus = (status: AttendanceStatus) => {
    setRows((prev) => prev.map((r) => ({ ...r, status })));
  };

  const updateRow = (studentId: string, field: keyof StudentRow, value: string) => {
    setRows((prev) => prev.map((r) => (r.studentId === studentId ? { ...r, [field]: value } : r)));
  };

  const summary = savedSummary;
  // On the class page an unsaved register is not shown as a roster to fill in: it links to the Attendance page.
  const classNotMarked =
    isMarkable && !loadingRoster && !loadingClasses && rows.length > 0 && savedSummary.total === 0 && !holiday;
  const trendSeries = useMemo(() => buildAttendanceTrendSeries(trendRecords), [trendRecords]);

  const handleSave = async () => {
    if (!isMarkable || rows.length === 0 || holiday) return;
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      await markClassAttendance(token, selectedClassId, {
        date,
        session,
        records: rows.map((r) => ({
          studentId: r.studentId,
          status: r.status,
          remarks: r.remarks || undefined,
        })),
      });
      const counts = { total: rows.length, present: 0, absent: 0, late: 0, excused: 0 };
      for (const r of rows) {
        if (r.status in counts) counts[r.status as keyof typeof counts]++;
      }
      setSavedSummary(counts);
      void loadTrend();
      toast.success('Attendance saved.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  };

  const contextLabel = date
    ? `Selected date: ${date}`
    : selectedTerm
      ? `${selectedTerm.name} (${academicYear?.name ?? ''})`
      : academicYear?.name ?? 'All records';

  return (
    <div className="space-y-5">
      {/* KPI Cards (left out on a class page) */}
      {!holiday && !fixedClass && (
        <AttendanceKpiRow
          summary={summary}
          totalLabel={isMarkable ? 'Class roster' : 'Records marked'}
          contextLabel={contextLabel}
        />
      )}

      {/* Filters */}
      <div className="bg-[var(--krakye-surface)] rounded-3xl p-5 border border-[var(--krakye-border)]/70 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          {periodFilters ? (
            <>
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5">
                  Academic Year
                </label>
                <StyledSelect
                  value={periodFilters.selectedYearId}
                  onChange={(e) => periodFilters.onSelectYear(e.target.value)}
                  className="h-[38px] w-full bg-[var(--krakye-tint)]/40 border border-[var(--krakye-border)] rounded-xl px-3 text-xs font-semibold text-[var(--krakye-text)] focus:bg-white focus:outline-none"
                >
                  {periodFilters.years.map((y) => (
                    <option key={y._id} value={y._id}>
                      {y.name} {y.isCurrent ? '(Current)' : ''}
                    </option>
                  ))}
                </StyledSelect>
              </div>

              <div className="lg:col-span-2">
                <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5">
                  Term
                </label>
                <StyledSelect
                  value={periodFilters.selectedTermId}
                  onChange={(e) => periodFilters.onSelectTerm(e.target.value)}
                  className="h-[38px] w-full bg-[var(--krakye-tint)]/40 border border-[var(--krakye-border)] rounded-xl px-3 text-xs font-semibold text-[var(--krakye-text)] focus:bg-white focus:outline-none"
                >
                  {periodFilters.yearTerms.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name} {t.isCurrent ? '(Current)' : ''}
                    </option>
                  ))}
                </StyledSelect>
              </div>
            </>
          ) : null}

          {fixedClass ? null : (
          <div className={periodFilters ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5">
              Class
            </label>
            <StyledSelect
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              disabled={loadingClasses}
              className="h-[38px] w-full bg-[var(--krakye-tint)]/40 border border-[var(--krakye-border)] rounded-xl px-3 text-xs font-semibold text-[var(--krakye-text)] focus:bg-white focus:outline-none"
            >
              <option value="all">All Classes</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </StyledSelect>
          </div>
          )}

          <div className={periodFilters ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5">
              Date
            </label>
            <DatePicker
              value={date}
              onChange={setDate}
              placeholder="All dates in the term"
              minDate={minDate}
              maxDate={maxDate}
              allowClear
            />
          </div>

          <div className={periodFilters ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5">
              Session
            </label>
            <div className="h-[38px] flex gap-1 p-1 rounded-xl bg-gray-100/90 border border-gray-200/70">
              {SESSION_OPTIONS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setSession(s.value)}
                  className={`flex-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                    session === s.value
                      ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {s.label === 'Full Day' ? 'Day' : s.label}
                </button>
              ))}
            </div>
          </div>

          {fixedClass ? null : (
          <div className="lg:col-span-3 flex lg:justify-end">
            <button
              type="button"
              onClick={openHolidayConfirm}
              disabled={!date || loadingEvents || Boolean(holidayError) || creatingHoliday || Boolean(holiday) || !dateIsInYear || !academicYear}
              className="h-[38px] w-full lg:w-auto inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--krakye-border)] bg-white px-3.5 text-xs font-semibold text-[var(--krakye-text)] hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <CalendarOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              {holiday ? 'Holiday marked' : creatingHoliday ? 'Marking…' : 'Mark Holiday'}
            </button>
          </div>
          )}
        </div>

        {holidayError && (
          <p className="text-xs text-red-600">{holidayError}</p>
        )}
      </div>

      {holiday && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>{holiday.title}</strong> is recorded for this date. Student attendance is disabled.
        </div>
      )}

      {fixedClass && !loadingClasses && classes.length === 0 && academicYear ? (
        <div className="rounded-2xl border border-[var(--krakye-border)] bg-white px-4 py-3 text-sm text-[var(--krakye-muted)]">
          There is no {fixedClass.name} in {academicYear.name}, so there is no attendance to show.
        </div>
      ) : null}

      {/* Donut & Line Charts */}
      {!holiday && (
        <AttendanceDonutPanel
          summary={summary}
          trendSeries={trendSeries}
          subjectLabel="records"
        />
      )}

      {/* Roster / Records Table (on the class page, a link to mark an unsaved register) */}
      {fixedClass && classNotMarked ? (
        <div className="bg-[var(--krakye-surface)] rounded-3xl shadow-sm border border-[var(--krakye-border)]/70 px-6 py-10 text-center">
          <div className="w-11 h-11 mx-auto rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-[var(--krakye-text)]">
            {date === todayString()
              ? 'Attendance has not been marked for today'
              : `Attendance has not been marked for ${formatNoticeDate(date)}`}
          </p>
          <p className="mt-1 text-xs text-[var(--krakye-muted)]">
            Roll call for {classes[0]?.name ?? fixedClass.name} is marked on the Attendance page.
          </p>
          <Link
            href={`/dashboard/attendance?yearId=${academicYearId}&classId=${selectedClassId}&date=${date}`}
            className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold transition"
          >
            <CalendarCheck className="w-4 h-4" />
            Mark attendance
          </Link>
        </div>
      ) : (
      <div className="bg-[var(--krakye-surface)] rounded-3xl shadow-sm border border-[var(--krakye-border)]/70 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm font-semibold text-[var(--krakye-text)]">
              {isMarkable
                ? `${rows.length} student${rows.length !== 1 ? 's' : ''}`
                : `${historyRows.length} attendance record${historyRows.length !== 1 ? 's' : ''}`}
            </h3>
            {isMarkable && rows.length > 0 && savedSummary.total === 0 && !holiday && (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                Not yet saved for {date}
              </span>
            )}
            {!isMarkable && !holiday && (
              <p className="text-[11px] text-[var(--krakye-muted)]">
                Choose a class and date to mark or edit roll call.
              </p>
            )}
          </div>
          {isMarkable && rows.length > 0 && !holiday && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--krakye-muted)] mr-1">Mark all:</span>
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setAllStatus(s.value)}
                  disabled={Boolean(holiday)}
                  className="px-3 py-1 rounded-full text-[11px] font-semibold border border-gray-200 bg-white text-gray-600 hover:border-[var(--krakye-purple)] hover:text-[var(--krakye-purple)] transition cursor-pointer"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loadingRoster || loadingClasses ? (
          <div className="flex items-center justify-center py-16">
            <LoadingCap className="py-0" />
          </div>
        ) : holiday ? (
          <div className="text-center py-16">
            <CalendarCheck className="w-9 h-9 mx-auto text-amber-500 mb-2" />
            <p className="text-sm font-semibold text-amber-800">{holiday.title}</p>
            <p className="mt-1 text-xs text-gray-500">No student attendance is required on this date.</p>
          </div>
        ) : !isMarkable ? (
          historyRows.length === 0 ? (
            <div className="text-center py-16">
              <Users className="w-9 h-9 mx-auto text-gray-300 mb-2" />
              <p className="text-sm text-gray-400">
                No attendance records logged for the selected filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-gray-50/90">
                  <tr>
                    <th className="w-12 px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">#</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Student</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Class</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Date</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Status</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {historyRows.slice(0, shownRecords).map((rec, index) => {
                    const statusOpt = STATUS_OPTIONS.find((o) => o.value === rec.status);
                    return (
                      <tr key={rec.id} className="transition-colors hover:bg-[var(--krakye-tint)]/35">
                        <td className="px-4 py-3 text-xs font-medium text-gray-400">{index + 1}</td>
                        <td className="px-4 py-3">
                          <p className="whitespace-nowrap text-sm font-medium text-gray-800">
                            {rec.firstName} {rec.lastName}
                          </p>
                          <p className="text-[11px] text-[var(--krakye-muted)]">{rec.studentNumber}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-gray-700">{rec.className}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">{rec.date}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                              statusOpt?.activeClass ?? 'bg-gray-100 text-gray-600 border-gray-200'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="max-w-[16rem] truncate px-4 py-3 text-xs text-gray-500">{rec.remarks || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <ShowMoreRecords
                shown={Math.min(shownRecords, historyRows.length)}
                total={historyRows.length}
                onMore={() => setShownRecords((count) => count + RECORDS_STEP)}
              />
            </div>
          )
        ) : rows.length === 0 ? (
          <div className="text-center py-16">
            <Users className="w-9 h-9 mx-auto text-gray-300 mb-2" />
            <p className="text-sm text-gray-400">No students enrolled in this class</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-gray-50/90">
                <tr>
                  <th className="w-12 px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">#</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Student</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Status</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row, idx) => (
                  <tr key={row.studentId} className="transition-colors hover:bg-[var(--krakye-tint)]/30">
                    <td className="px-4 py-3 text-xs font-medium text-gray-400">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {row.photoUrl ? (
                          <NextImage src={row.photoUrl} width={36} height={36} unoptimized={!canOptimizeImage(row.photoUrl)} alt={row.firstName} className="h-9 w-9 shrink-0 rounded-full object-cover" />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--krakye-tint)]">
                            <span className="text-xs font-bold text-[var(--krakye-purple)]">
                              {row.firstName[0]}
                              {row.lastName[0]}
                            </span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="whitespace-nowrap text-sm font-medium text-gray-800">
                            {row.firstName} {row.lastName}
                          </p>
                          <p className="text-[11px] font-mono text-gray-400">{row.studentNumber}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        {STATUS_OPTIONS.map((s) => (
                          <button
                            key={s.value}
                            type="button"
                            onClick={() => updateRow(row.studentId, 'status', s.value)}
                            disabled={Boolean(holiday)}
                            className={`whitespace-nowrap px-3 py-1 rounded-full border text-[11px] font-semibold transition cursor-pointer ${
                              row.status !== s.value
                                ? 'bg-gray-50 border-gray-200/80 text-gray-500 hover:text-gray-700 hover:bg-white'
                                : savedSummary.total > 0
                                  ? s.activeClass
                                  : 'bg-white border-dashed border-gray-400 text-gray-700'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        placeholder="Remark..."
                        value={row.remarks}
                        onChange={(e) => updateRow(row.studentId, 'remarks', e.target.value)}
                        disabled={Boolean(holiday)}
                        className="w-40 text-xs bg-gray-50 border border-gray-200 rounded-xl px-3 py-1.5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > 0 && !holiday && (
          <div className="flex items-center justify-between px-5 py-4 border-t border-gray-100 bg-gray-50/40">
            {error && <p className="text-xs text-red-500">{error}</p>}
            {!error && <span />}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || Boolean(holiday)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold rounded-full transition cursor-pointer shadow-sm"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CalendarCheck className="w-4 h-4" />
              )}
              {saving ? 'Saving…' : 'Save Attendance'}
            </button>
          </div>
        )}
      </div>
      )}

      <ConfirmModal
        open={holidayConfirmOpen}
        title="Mark Date as School Holiday"
        description={`Mark ${date} as a school-wide holiday? Attendance will not be required for students or staff on this day.`}
        confirmLabel="Mark Holiday"
        busyLabel="Marking…"
        busy={creatingHoliday}
        onCancel={closeHolidayConfirm}
        onConfirm={() => void confirmMarkHoliday()}
      />
    </div>
  );
}

// ─── Teacher Attendance Tab ───────────────────────────────────────────────────

interface TeacherRow {
  userId: string;
  membershipId: string;
  firstName: string;
  lastName: string;
  email?: string;
  photoUrl?: string;
  /** Null until someone marks this teacher (by check-in or here): never assumed present. */
  status: AttendanceStatus | null;
  checkInTime: string;
  remarks: string;
}

interface TeacherHistoryRow {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  date: string;
  status: AttendanceStatus;
  checkInTime: string;
  remarks: string;
}

/** One day's roll call over every teacher: each mark counted, the rest unmarked. */
function rollCallCounts(rows: TeacherRow[]): AttendanceCounts {
  const counts = { total: rows.length, present: 0, absent: 0, late: 0, excused: 0, unmarked: 0 };
  for (const row of rows) {
    if (row.status === null) counts.unmarked += 1;
    else counts[row.status] += 1;
  }
  return counts;
}

export function TeacherAttendanceTab({
  academicYear,
  selectedTerm,
  isCurrentTerm = true,
}: AttendanceFilterContextProps) {
  const { date, setDate, minDate, maxDate } = useAttendanceDate(selectedTerm, isCurrentTerm);
  const [shownRecords, setShownRecords] = useState(RECORDS_STEP);
  const trendRequest = useRef(0);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [rows, setRows] = useState<TeacherRow[]>([]);
  const [historyRows, setHistoryRows] = useState<TeacherHistoryRow[]>([]);
  const [savedSummary, setSavedSummary] = useState<AttendanceCounts>({
    total: 0,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
  });
  const [trendRecords, setTrendRecords] = useState<Array<{ date: string; status: AttendanceStatus }>>([]);
  const [loadingTeachers, setLoadingTeachers] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    holiday,
    loadingEvents,
    creating: creatingHoliday,
    error: holidayError,
    dateIsInYear,
    confirmOpen: holidayConfirmOpen,
    openConfirm: openHolidayConfirm,
    closeConfirm: closeHolidayConfirm,
    confirmMarkHoliday,
  } = useAttendanceHoliday(academicYear, date);

  const isMarkable = Boolean(date) && date <= todayString();

  const periodRange = useMemo(() => {
    if (selectedTerm) {
      return {
        from: selectedTerm.startDate.slice(0, 10),
        to: selectedTerm.endDate.slice(0, 10),
      };
    }
    if (academicYear) {
      return {
        from: academicYear.startDate.slice(0, 10),
        to: academicYear.endDate.slice(0, 10),
      };
    }
    return undefined;
  }, [selectedTerm, academicYear]);

  const filterRange = useMemo(() => {
    if (date) return undefined;
    return periodRange;
  }, [date, periodRange]);

  const loadTrend = useCallback(async () => {
    const request = ++trendRequest.current;
    const token = getAccessToken();
    if (!token) return;
    try {
      const { records } = await getTeacherAttendance(token, undefined, periodRange);
      if (request === trendRequest.current) setTrendRecords(records.map((r) => ({ date: r.date, status: r.status })));
    } catch {
      setTrendRecords([]);
    }
  }, [periodRange]);

  useEffect(() => {
    void Promise.resolve().then(() => loadTrend());
  }, [loadTrend]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    Promise.resolve().then(() => {
      setLoadingTeachers(true);
      getMembers(token, 'teacher')
        // The roll call is for teachers still at the school.
        .then(({ members }) => setTeachers(members.filter((m) => m.status === 'active')))
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoadingTeachers(false));
    });
  }, []);

  useEffect(() => {
    if (teachers.length === 0) return;
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setLoadingRecords(true);
      setShownRecords(RECORDS_STEP);
      setError(null);
      if (isMarkable) {
        getTeacherAttendance(token, date)
          .then(({ records }) => {
            if (cancelled) return;
            const recordMap = new Map(
              (records as TeacherAttendanceRecord[]).map((r) => [
                typeof r.teacherUserId === 'string' ? r.teacherUserId : r.teacherUserId._id,
                r,
              ]),
            );
            setHistoryRows([]);
            const nextRows: TeacherRow[] = teachers.map((t) => {
              const existing = recordMap.get(t.userId);
              return {
                userId: t.userId,
                membershipId: t.membershipId,
                firstName: t.firstName,
                lastName: t.lastName,
                email: t.email,
                photoUrl: t.photoUrl,
                status: existing?.status ?? null,
                checkInTime: existing?.checkInTime ?? '',
                remarks: existing?.remarks ?? '',
              };
            });
            setRows(nextRows);
            setSavedSummary(rollCallCounts(nextRows));
          })
          .catch(() => {
            if (cancelled) return;
            setSavedSummary({ total: 0, present: 0, absent: 0, late: 0, excused: 0 });
            setHistoryRows([]);
            setRows(
              teachers.map((t) => ({
                userId: t.userId,
                membershipId: t.membershipId,
                firstName: t.firstName,
                lastName: t.lastName,
                email: t.email,
                photoUrl: t.photoUrl,
                status: null,
                checkInTime: '',
                remarks: '',
              })),
            );
          })
          .finally(() => {
            if (!cancelled) setLoadingRecords(false);
          });
      } else {
        getTeacherAttendance(token, undefined, filterRange)
          .then(({ records }) => {
            if (cancelled) return;
            const counts = { total: records.length, present: 0, absent: 0, late: 0, excused: 0 };
            for (const r of records) {
              if (r.status in counts) counts[r.status as keyof typeof counts]++;
            }
            setSavedSummary(counts);
            setRows([]);
            setHistoryRows(
              records.map((r) => {
                const t = typeof r.teacherUserId === 'object' ? r.teacherUserId : null;
                return {
                  id: r._id,
                  firstName: t?.firstName ?? 'Teacher',
                  lastName: t?.lastName ?? '',
                  email: t?.email,
                  date: r.date.slice(0, 10),
                  status: r.status,
                  checkInTime: r.checkInTime ?? '',
                  remarks: r.remarks ?? '',
                };
              }),
            );
          })
          .catch(() => {
            if (cancelled) return;
            setSavedSummary({ total: 0, present: 0, absent: 0, late: 0, excused: 0 });
            setRows([]);
            setHistoryRows([]);
          })
          .finally(() => {
            if (!cancelled) setLoadingRecords(false);
          });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [teachers, date, isMarkable, filterRange]);

  const setAllStatus = (status: AttendanceStatus) => {
    setRows((prev) => prev.map((r) => ({ ...r, status })));
  };

  const updateRow = (userId: string, field: keyof TeacherRow, value: string) => {
    setRows((prev) => prev.map((r) => (r.userId === userId ? { ...r, [field]: value } : r)));
  };

  const summary = savedSummary;
  const trendSeries = useMemo(() => buildAttendanceTrendSeries(trendRecords), [trendRecords]);

  const markedRows = rows.filter((r): r is TeacherRow & { status: AttendanceStatus } => r.status !== null);

  const handleSave = async () => {
    if (!isMarkable || markedRows.length === 0 || holiday) return;
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      await markTeacherAttendance(token, {
        date,
        // Only the teachers someone marked; the rest stay unmarked.
        records: markedRows.map((r) => ({
          teacherUserId: r.userId,
          status: r.status,
          checkInTime: r.checkInTime || undefined,
          remarks: r.remarks || undefined,
        })),
      });
      setSavedSummary(rollCallCounts(rows));
      void loadTrend();
      toast.success('Attendance saved.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  };

  const loading = loadingTeachers || loadingRecords;
  const contextLabel = date
    ? `Selected date: ${date}`
    : selectedTerm
      ? `${selectedTerm.name} (${academicYear?.name ?? ''})`
      : academicYear?.name ?? 'All records';

  return (
    <div className="space-y-5">
      {!holiday && (
        <AttendanceKpiRow
          summary={summary}
          totalLabel={isMarkable ? 'Teachers' : 'Records marked'}
          contextLabel={contextLabel}
        />
      )}

      <div className="bg-[var(--krakye-surface)] rounded-3xl p-5 border border-[var(--krakye-border)]/70 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5">
              Date
            </label>
            <DatePicker
              value={date}
              onChange={setDate}
              placeholder="All dates in the term"
              minDate={minDate}
              maxDate={maxDate}
              allowClear
            />
          </div>

          <div className="lg:col-span-9 flex lg:justify-end">
            <button
              type="button"
              onClick={openHolidayConfirm}
              disabled={!date || loadingEvents || Boolean(holidayError) || creatingHoliday || Boolean(holiday) || !dateIsInYear || !academicYear}
              className="h-[38px] w-full lg:w-auto inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--krakye-border)] bg-white px-3.5 text-xs font-semibold text-[var(--krakye-text)] hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <CalendarOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              {holiday ? 'Holiday marked' : creatingHoliday ? 'Marking…' : 'Mark Holiday'}
            </button>
          </div>
        </div>

        {holidayError && (
          <p className="text-xs text-red-600">{holidayError}</p>
        )}
      </div>

      {holiday && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>{holiday.title}</strong> is recorded for this date. Staff attendance is disabled.
        </div>
      )}

      {!holiday && (
        <AttendanceDonutPanel
          summary={summary}
          trendSeries={trendSeries}
          subjectLabel={isMarkable ? 'teachers' : 'records'}
        />
      )}

      <div className="bg-[var(--krakye-surface)] rounded-3xl shadow-sm border border-[var(--krakye-border)]/70 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-sm font-semibold text-[var(--krakye-text)]">
              {loading
                ? <Loader size="sm" />
                : isMarkable
                  ? `${rows.length} teacher${rows.length !== 1 ? 's' : ''}`
                  : `${historyRows.length} attendance record${historyRows.length !== 1 ? 's' : ''}`}
            </h3>
            {!loading && isMarkable && rows.length > 0 && savedSummary.unmarked === rows.length && !holiday && (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                Not yet saved for {date}
              </span>
            )}
            {!isMarkable && !holiday && (
              <p className="text-[11px] text-[var(--krakye-muted)]">
                Select a specific date to mark or edit staff roll call.
              </p>
            )}
          </div>
          {isMarkable && rows.length > 0 && !holiday && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--krakye-muted)] mr-1">Mark all:</span>
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setAllStatus(s.value)}
                  disabled={Boolean(holiday)}
                  className="px-3 py-1 rounded-full text-[11px] font-semibold border border-gray-200 bg-white text-gray-600 hover:border-[var(--krakye-purple)] hover:text-[var(--krakye-purple)] transition cursor-pointer"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <LoadingCap className="py-0" />
          </div>
        ) : holiday ? (
          <div className="text-center py-16">
            <CalendarCheck className="w-9 h-9 mx-auto text-amber-500 mb-2" />
            <p className="text-sm font-semibold text-amber-800">{holiday.title}</p>
            <p className="mt-1 text-xs text-gray-500">No teacher attendance is required on this date.</p>
          </div>
        ) : !isMarkable ? (
          historyRows.length === 0 ? (
            <div className="text-center py-16">
              <Users className="w-9 h-9 mx-auto text-gray-300 mb-2" />
              <p className="text-sm text-gray-400">
                No teacher attendance records logged for the selected filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-gray-50/90">
                  <tr>
                    <th className="w-12 px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">#</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Teacher</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Date</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Check-In</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Status</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {historyRows.slice(0, shownRecords).map((rec, index) => {
                    const statusOpt = STATUS_OPTIONS.find((o) => o.value === rec.status);
                    return (
                      <tr key={rec.id} className="transition-colors hover:bg-[var(--krakye-tint)]/35">
                        <td className="px-4 py-3 text-xs font-medium text-gray-400">{index + 1}</td>
                        <td className="px-4 py-3">
                          <p className="whitespace-nowrap text-sm font-medium text-gray-800">
                            {rec.firstName} {rec.lastName}
                          </p>
                          {rec.email && <p className="text-[11px] text-[var(--krakye-muted)]">{rec.email}</p>}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">{rec.date}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">{rec.checkInTime || '—'}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                              statusOpt?.activeClass ?? 'bg-gray-100 text-gray-600 border-gray-200'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="max-w-[16rem] truncate px-4 py-3 text-xs text-gray-500">{rec.remarks || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <ShowMoreRecords
                shown={Math.min(shownRecords, historyRows.length)}
                total={historyRows.length}
                onMore={() => setShownRecords((count) => count + RECORDS_STEP)}
              />
            </div>
          )
        ) : rows.length === 0 ? (
          <div className="text-center py-16">
            <Users className="w-9 h-9 mx-auto text-gray-300 mb-2" />
            <p className="text-sm text-gray-400">No teachers found in this school</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-gray-50/90">
                <tr>
                  <th className="w-12 px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">#</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Teacher</th>
                  {STATUS_OPTIONS.map((s) => (
                    <th key={s.value} className="w-20 px-2 py-2.5 text-center text-xs font-semibold text-gray-500 whitespace-nowrap">
                      {s.label}
                    </th>
                  ))}
                  <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Check-In</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row, idx) => (
                  <tr key={row.userId} className="transition-colors hover:bg-[var(--krakye-tint)]/30">
                    <td className="px-4 py-3 text-xs font-medium text-gray-400">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {row.photoUrl ? (
                          <NextImage src={row.photoUrl} width={36} height={36} unoptimized={!canOptimizeImage(row.photoUrl)} alt={row.firstName} className="h-9 w-9 shrink-0 rounded-full object-cover" />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--krakye-tint)]">
                            <span className="text-xs font-bold text-[var(--krakye-purple)]">
                              {row.firstName[0]}
                              {row.lastName[0]}
                            </span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="whitespace-nowrap text-sm font-medium text-gray-800">
                            {row.firstName} {row.lastName}
                          </p>
                          {row.email && <p className="text-xs text-gray-400">{row.email}</p>}
                        </div>
                      </div>
                    </td>
                    {STATUS_OPTIONS.map((s) => (
                      <td key={s.value} className="px-2 py-3 text-center">
                        <input
                          type="radio"
                          name={`teacher-status-${row.userId}`}
                          value={s.value}
                          checked={row.status === s.value}
                          onChange={() => updateRow(row.userId, 'status', s.value)}
                          disabled={Boolean(holiday)}
                          aria-label={`${row.firstName} ${row.lastName}: ${s.label}`}
                          className="h-4 w-4 cursor-pointer accent-[var(--krakye-purple)] disabled:cursor-not-allowed"
                        />
                      </td>
                    ))}
                    <td className="px-4 py-3">
                      <div className={`w-32 ${holiday ? 'pointer-events-none opacity-50' : ''}`}>
                        <TimePicker
                          value={row.checkInTime}
                          onChange={(value) => updateRow(row.userId, 'checkInTime', value)}
                          placeholder="Time"
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        placeholder="Remark…"
                        value={row.remarks}
                        onChange={(e) => updateRow(row.userId, 'remarks', e.target.value)}
                        disabled={Boolean(holiday)}
                        className="w-36 text-xs bg-gray-50 border border-gray-200 rounded-xl px-3 py-1.5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > 0 && !holiday && (
          <div className="flex items-center justify-between px-5 py-4 border-t border-gray-100 bg-gray-50/40">
            {error && <p className="text-xs text-red-500">{error}</p>}
            {!error && <span />}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || Boolean(holiday) || markedRows.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-full transition cursor-pointer shadow-sm"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CalendarCheck className="w-4 h-4" />
              )}
              {saving ? 'Saving…' : 'Save Attendance'}
            </button>
          </div>
        )}
      </div>

      <ConfirmModal
        open={holidayConfirmOpen}
        title="Mark Date as School Holiday"
        description={`Mark ${date} as a school-wide holiday? Attendance will not be required for students or staff on this day.`}
        confirmLabel="Mark Holiday"
        busyLabel="Marking…"
        busy={creatingHoliday}
        onCancel={closeHolidayConfirm}
        onConfirm={() => void confirmMarkHoliday()}
      />
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────


/**
 * The class page's Attendance tab: the same view as Attendance → Students with this class
 * chosen, plus its own academic year and term filters.
 */
export function ClassAttendanceWorkspace({
  className,
  gradeLevelId,
  academicYearId,
  termId,
}: {
  className: string;
  gradeLevelId?: string;
  /** The class's own year and the class page's term, used as the starting filters. */
  academicYearId: string;
  termId?: string;
}) {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [selectedYearId, setSelectedYearId] = useState(academicYearId);
  const [selectedTermId, setSelectedTermId] = useState(termId ?? '');
  const fixedClass = useMemo(() => ({ name: className, gradeLevelId }), [className, gradeLevelId]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    Promise.all([getAcademicYears(token), getTerms(token)])
      .then(([{ academicYears }, { terms: allTerms }]) => {
        setYears(academicYears);
        setTerms(allTerms);
        if (!termId) {
          const yearTerms = allTerms.filter((t) => t.academicYearId === academicYearId);
          const current = yearTerms.find((t) => t.isCurrent) ?? yearTerms[0];
          if (current) setSelectedTermId(current._id);
        }
      })
      .catch(() => {});
  }, [academicYearId, termId]);

  const yearTerms = useMemo(
    () => terms.filter((t) => t.academicYearId === selectedYearId),
    [terms, selectedYearId],
  );

  const handleSelectYear = (nextYearId: string) => {
    setSelectedYearId(nextYearId);
    const matching = terms.filter((t) => t.academicYearId === nextYearId);
    const current = matching.find((t) => t.isCurrent) ?? matching[matching.length - 1];
    setSelectedTermId(current?._id ?? '');
  };

  return (
    <StudentAttendanceTab
      fixedClass={fixedClass}
      periodFilters={{
        years,
        selectedYearId,
        onSelectYear: handleSelectYear,
        yearTerms,
        selectedTermId,
        onSelectTerm: setSelectedTermId,
      }}
      academicYear={years.find((y) => y._id === selectedYearId)}
      selectedTerm={yearTerms.find((t) => t._id === selectedTermId)}
    />
  );
}
