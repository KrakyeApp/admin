'use client';

import { ArrowRight, GraduationCap, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Skeleton } from '@/components/skeleton';
import {
  getClassRegisters,
  getTeacherAttendance,
  type ClassRegistersResponse,
  type SchoolMember,
  type TeacherAttendanceRecord,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

export type AttendanceGroup = 'students' | 'teachers';
type SegmentKey = 'present' | 'absent' | 'excused' | 'unmarked';

export interface AttendanceCardCounts {
  /** Everyone who should be marked today (enrolled students, or active teachers), or every mark in a term. */
  total: number;
  present: number;
  absent: number;
  excused: number;
  unmarked: number;
}

const SEGMENTS: { key: SegmentKey; label: string; color: string; width: number }[] = [
  { key: 'present', label: 'Present', color: '#7C3AED', width: 26 },
  { key: 'absent', label: 'Absent', color: '#F5A623', width: 20 },
  { key: 'excused', label: 'Excused', color: '#94A3B8', width: 16 },
  { key: 'unmarked', label: 'Unmarked', color: '#E5E7EB', width: 14 },
];

export const EMPTY_COUNTS: AttendanceCardCounts = { total: 0, present: 0, absent: 0, excused: 0, unmarked: 0 };

/** Whole percentages that always add up to 100 (largest remainders get the spare points). */
function percentages(counts: AttendanceCardCounts): Record<SegmentKey, number> {
  const result: Record<SegmentKey, number> = { present: 0, absent: 0, excused: 0, unmarked: 0 };
  if (counts.total <= 0) return result;
  const exact = SEGMENTS.map(({ key }) => ({ key, value: (counts[key] / counts.total) * 100 }));
  let spare = 100;
  for (const item of exact) {
    result[item.key] = Math.floor(item.value);
    spare -= result[item.key];
  }
  [...exact]
    .sort((a, b) => (b.value - Math.floor(b.value)) - (a.value - Math.floor(a.value)))
    .slice(0, spare)
    .forEach((item) => { result[item.key] += 1; });
  return result;
}

function studentCounts(registers: ClassRegistersResponse): AttendanceCardCounts {
  const counts = { ...EMPTY_COUNTS };
  for (const register of registers.classes) {
    counts.total += register.enrolled;
    // Late still came to school, as on the rest of the dashboard.
    counts.present += register.present + register.late;
    counts.absent += register.absent;
    counts.excused += register.excused;
    counts.unmarked += Math.max(0, register.enrolled - register.marked);
  }
  return counts;
}

function teacherCounts(teachers: SchoolMember[], records: TeacherAttendanceRecord[]): AttendanceCardCounts {
  const active = new Set(teachers.filter((t) => t.status === 'active').map((t) => t.userId));
  const counts = { ...EMPTY_COUNTS, total: active.size };
  const seen = new Set<string>();
  for (const record of records) {
    const id = typeof record.teacherUserId === 'string' ? record.teacherUserId : record.teacherUserId._id;
    if (!active.has(id) || seen.has(id)) continue;
    seen.add(id);
    if (record.status === 'present' || record.status === 'late') counts.present += 1;
    else if (record.status === 'absent') counts.absent += 1;
    else if (record.status === 'excused') counts.excused += 1;
  }
  counts.unmarked = counts.total - seen.size;
  return counts;
}

/**
 * Today's attendance on the dashboard: every enrolled student (or every active teacher), split into
 * present, absent, excused and not yet marked. Students and teachers switch with the toggle.
 */
export function TodayAttendanceCard({
  teachers,
  teachersLoaded,
}: {
  /** The school's teachers, as the dashboard already loads them for the Teachers tile. */
  teachers: SchoolMember[];
  teachersLoaded: boolean;
}) {
  const [group, setGroup] = useState<AttendanceGroup>('students');
  const [registers, setRegisters] = useState<ClassRegistersResponse | null>(null);
  const [teacherRecords, setTeacherRecords] = useState<TeacherAttendanceRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        // The registers carry the school's own "today", so both halves use the same day.
        const next = await getClassRegisters(token);
        if (cancelled) return;
        setRegisters(next);
        const teacherDay = await getTeacherAttendance(token, next.today).catch(() => null);
        if (cancelled) return;
        setTeacherRecords(teacherDay?.records ?? []);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const counts = useMemo(() => {
    if (group === 'teachers') return teacherCounts(teachers, teacherRecords);
    return registers ? studentCounts(registers) : EMPTY_COUNTS;
  }, [group, registers, teachers, teacherRecords]);
  const ready = loaded && (group === 'students' || teachersLoaded);
  const offDay = registers
    ? registers.holiday
      ? `Today is ${registers.holiday.title}.`
      : registers.isWeekend
        ? 'Today is a weekend.'
        : !registers.term
          ? 'No term is running today.'
          : null
    : null;

  const unavailable = failed && group === 'students';
  return (
    <AttendanceCard
      title="Today's Attendance"
      group={group}
      onGroup={setGroup}
      ready={ready}
      counts={counts}
      total={unavailable ? '—' : counts.total.toLocaleString()}
      totalLabel={group === 'students' ? 'Students' : 'Teachers'}
      note={unavailable ? "Could not load today's registers." : offDay}
    />
  );
}

/** The dashboard's attendance ring, for students or teachers. */
export function AttendanceCard({
  title,
  group,
  onGroup,
  ready,
  counts,
  total,
  totalLabel,
  note,
  hideUnmarked = false,
}: {
  title: string;
  group: AttendanceGroup;
  onGroup: (group: AttendanceGroup) => void;
  ready: boolean;
  counts: AttendanceCardCounts;
  /** The figure inside the ring. */
  total: string;
  totalLabel: string;
  note: string | null;
  hideUnmarked?: boolean;
}) {
  const pct = percentages(counts);
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  // Each arc starts where the ones before it end.
  const arcs = SEGMENTS.map((segment, index) => ({
    ...segment,
    dash: (pct[segment.key] / 100) * circumference,
    offset: SEGMENTS.slice(0, index).reduce((sum, previous) => sum + (pct[previous.key] / 100) * circumference, 0),
  }));

  return (
    <section className="lg:col-span-4 bg-[var(--krakye-surface)] rounded-3xl p-6 sm:p-7 border border-[var(--krakye-border)]/70 shadow-sm flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 text-lg font-bold leading-snug text-[var(--krakye-text)]">{title}</h2>
        <div role="tablist" aria-label="Whose attendance" className="flex shrink-0 rounded-full bg-[var(--krakye-bg)] p-1">
          {([
            { value: 'students', label: 'Students', Icon: GraduationCap },
            { value: 'teachers', label: 'Teachers', Icon: Users },
          ] as const).map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={group === value}
              onClick={() => onGroup(value)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                group === value
                  ? 'bg-[var(--krakye-purple)] text-white shadow-xs'
                  : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {!ready ? (
        <>
          <div className="flex items-center justify-center my-2">
            <span aria-hidden className="w-52 h-52 rounded-full border-[18px] border-[var(--krakye-border)]/70 animate-pulse" />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-20" />
          </div>
        </>
      ) : (
        <>
          <div className="relative flex items-center justify-center my-2">
            <svg className="w-52 h-52 -rotate-90 overflow-visible" viewBox="0 0 160 160" aria-hidden>
              <circle cx="80" cy="80" r={radius} fill="none" stroke="#F3F4F6" strokeWidth="18" />
              {arcs.map((arc) =>
                arc.dash > 0 ? (
                  <circle
                    key={arc.key}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={arc.width}
                    strokeDasharray={`${arc.dash} ${circumference}`}
                    strokeDashoffset={-arc.offset}
                    strokeLinecap="butt"
                  />
                ) : null,
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-bold text-[var(--krakye-text)] tabular-nums">
                {total}
              </span>
              <span className="text-xs text-[var(--krakye-muted)]">
                {totalLabel}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            {SEGMENTS.filter((segment) => !hideUnmarked || segment.key !== 'unmarked').map((segment) => (
              <div key={segment.key} className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2.5 h-2.5 shrink-0 rounded-full ${segment.key === 'unmarked' ? 'border border-gray-300' : ''}`}
                  style={{ backgroundColor: segment.color }}
                />
                <span className="text-[var(--krakye-muted)]">{segment.label}</span>
                <span className="ml-auto font-bold text-[var(--krakye-text)] tabular-nums">{pct[segment.key]}%</span>
              </div>
            ))}
          </div>

          {note ? <p className="text-xs text-center text-[var(--krakye-muted)]">{note}</p> : null}
        </>
      )}

      <Link
        href={`/dashboard/attendance?tab=${group}`}
        className="inline-flex items-center justify-center gap-1.5 self-center text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
      >
        View Attendance
        <ArrowRight className="w-3.5 h-3.5" />
      </Link>
    </section>
  );
}
