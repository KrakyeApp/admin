'use client';

import Link from 'next/link';
import { BellRing, CalendarOff, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  getClassRegisters,
  remindClassRegisters,
  type ClassRegister,
  type ClassRegistersResponse,
  type RegisterReminderResult,
} from '@/lib/api-client';
import { useAdmin } from '@/lib/admin-context';
import { getAccessToken } from '@/lib/auth-storage';
import { DatePicker } from '@/components/date-picker';
import { toast } from '@/lib/toast';

/** Matches the API: a class can be nudged again after 30 minutes. */
const REMINDER_COOLDOWN_MS = 30 * 60 * 1000;

const STATUS_STYLES: Record<ClassRegister['status'], { label: string; pill: string; dot: string }> = {
  recorded: {
    label: 'Recorded',
    pill: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:ring-emerald-300',
    dot: 'bg-emerald-500',
  },
  partial: {
    label: 'Partly Recorded',
    pill: 'bg-amber-50 text-amber-700 hover:bg-amber-100 hover:ring-amber-300',
    dot: 'bg-amber-500',
  },
  not_recorded: {
    label: 'Not Recorded',
    pill: 'bg-rose-50 text-rose-700 hover:bg-rose-100 hover:ring-rose-300',
    dot: 'bg-rose-500',
  },
  no_students: {
    label: 'No Students',
    pill: 'bg-gray-100 text-gray-500 hover:bg-gray-200 hover:ring-gray-300',
    dot: 'bg-gray-300',
  },
};

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === shiftDate(today, -1)) return 'Yesterday';
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function canRemind(register: ClassRegister, now: number): boolean {
  if (register.status !== 'not_recorded' && register.status !== 'partial') return false;
  if (!register.teacher) return false;
  return !register.lastReminder || now - Date.parse(register.lastReminder.at) >= REMINDER_COOLDOWN_MS;
}

function describeResult(result: RegisterReminderResult): string {
  const sent = result.reminded.length;
  const unreachable = result.reminded.filter((r) => r.phonesReached === 0).length;
  if (sent === 0) {
    if (result.skipped.some((s) => s.reason === 'recently_reminded')) return 'Already reminded in the last 30 minutes.';
    if (result.skipped.some((s) => s.reason === 'no_teacher')) return 'No class teacher is assigned to remind.';
    return 'Nothing to remind: every register is recorded.';
  }
  const base = sent === 1 ? `Reminder sent to ${result.reminded[0].teacherName}.` : `Reminders sent to ${sent} teachers.`;
  if (unreachable === 0) return base;
  return `${base} ${unreachable === sent && sent === 1 ? 'They' : `${unreachable} of them`} won't see it until notifications are on in the teacher app.`;
}

/**
 * Keeps the class chips on one row. When they don't fit, the row scrolls sideways and arrow
 * buttons appear on the side that has more to see.
 */
function ChipScroller({ children }: { children: ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const left = track.scrollLeft > 2;
    const right = track.scrollLeft + track.clientWidth < track.scrollWidth - 2;
    setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    for (const child of Array.from(track.children)) observer.observe(child);
    track.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      track.removeEventListener('scroll', measure);
    };
  }, [measure, children]);

  const scrollBy = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (track) track.scrollBy({ left: direction * track.clientWidth * 0.7, behavior: 'smooth' });
  };

  const arrow =
    'flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--krakye-border)] bg-white text-[var(--krakye-muted)] shadow-xs hover:border-[var(--krakye-purple)]/40 hover:text-[var(--krakye-purple)]';

  return (
    <div className="flex min-w-0 flex-1 basis-64 items-center gap-1">
      {edges.left ? (
        <button type="button" aria-label="Show earlier classes" onClick={() => scrollBy(-1)} className={arrow}>
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      ) : null}
      <div
        ref={trackRef}
        className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          maskImage: `linear-gradient(to right, ${edges.left ? 'transparent' : 'black'}, black 16px, black calc(100% - 16px), ${edges.right ? 'transparent' : 'black'})`,
        }}
      >
        {children}
      </div>
      {edges.right ? (
        <button type="button" aria-label="Show more classes" onClick={() => scrollBy(1)} className={arrow}>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

interface ClassRegistersPanelProps {
  /** Home hides the strip on days without a register and links to the Attendance page. */
  variant?: 'full' | 'summary';
  /** Opens a class's register below the panel (Attendance page). */
  onOpenClass?: (classSectionId: string, date: string) => void;
}

export function ClassRegistersPanel(props: ClassRegistersPanelProps) {
  const { bootstrap } = useAdmin();
  const permissions = bootstrap?.user.permissions ?? [];
  const enabled = bootstrap?.school.enabledModules.includes('attendance') ?? false;
  if (!bootstrap || !enabled || !permissions.includes('attendance:read')) return null;
  return <RegistersPanel {...props} mayRemind={permissions.includes('attendance:write')} />;
}

function RegistersPanel({
  variant = 'full',
  onOpenClass,
  mayRemind,
}: ClassRegistersPanelProps & { mayRemind: boolean }) {
  const [date, setDate] = useState<string | undefined>(undefined);
  const [data, setData] = useState<ClassRegistersResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const summary = variant === 'summary';

  const load = useCallback(async (forDate?: string) => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    try {
      const next = await getClassRegisters(token, forDate);
      setData(next);
      setDate(next.date);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load class registers.');
    } finally {
      setLoading(false);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const counts = useMemo(() => {
    const classes = data?.classes ?? [];
    const withStudents = classes.filter((c) => c.status !== 'no_students');
    return {
      total: withStudents.length,
      recorded: withStudents.filter((c) => c.status === 'recorded').length,
      outstanding: withStudents.filter((c) => c.status !== 'recorded'),
      remindable: mayRemind ? withStudents.filter((c) => canRemind(c, now)) : [],
    };
  }, [data, now, mayRemind]);

  async function remind(classSectionIds?: string[]) {
    const token = getAccessToken();
    if (!token || !date) return;
    setSending(classSectionIds?.[0] ?? 'all');
    try {
      const result = await remindClassRegisters(token, date, classSectionIds);
      const message = describeResult(result);
      if (result.reminded.length > 0) toast.success(message);
      else toast.info(message);
      await load(date);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the reminder.');
    } finally {
      setSending(null);
    }
  }

  const today = data?.today ?? '';
  const noSchool = data
    ? data.holiday
      ? {
          badge: data.holiday.category === 'vacation' ? 'Vacation' : 'Holiday',
          text: `${data.holiday.title}. No register to take.`,
        }
      : !data.term
        ? { badge: 'No Term', text: 'This day is outside the school term.' }
        : data.isWeekend
          ? { badge: 'Weekend', text: 'No register to take.' }
          : null
    : null;
  const pct = counts.total > 0 ? Math.round((counts.recorded / counts.total) * 100) : 0;

  // Home hides the strip on weekends and outside term, but says so on a holiday. The
  // Attendance page always shows it, since the admin may be stepping through earlier days.
  if (summary && (!data || error || (noSchool && !data.holiday) || (!noSchool && counts.total === 0))) return null;

  const allDone = counts.total > 0 && counts.outstanding.length === 0;
  const when = date === today ? 'today' : 'this day';

  return (
    <section className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-2xl border border-[var(--krakye-border)]/70 bg-[var(--krakye-surface)] px-4 py-3 shadow-sm">
      {!summary && date ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous day"
            onClick={() => void load(shiftDate(date, -1))}
            className="cursor-pointer rounded-full p-1.5 text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <DatePicker
            compact
            value={date}
            label={dayLabel(date, today)}
            maxDate={today || undefined}
            onChange={(next) => {
              if (next) void load(next);
            }}
          />
          <button
            type="button"
            aria-label="Next day"
            disabled={date >= today}
            onClick={() => void load(shiftDate(date, 1))}
            className="cursor-pointer rounded-full p-1.5 text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {loading && !data ? (
        <p className="text-sm text-[var(--krakye-muted)]">Loading class registers…</p>
      ) : error ? (
        <p className="text-sm text-rose-600">{error}</p>
      ) : noSchool ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-[var(--krakye-muted)]">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              data?.holiday ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-600'
            }`}
          >
            <CalendarOff className="h-3 w-3" />
            {noSchool.badge}
          </span>
          <span className={data?.holiday ? 'font-medium text-[var(--krakye-text)]' : ''}>{noSchool.text}</span>
        </p>
      ) : counts.total === 0 ? (
        <p className="text-sm text-[var(--krakye-muted)]">No classes with students this year.</p>
      ) : (
        <>
          <div className="flex min-w-[12rem] items-center gap-2.5">
            {allDone ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <ClipboardList className="h-4 w-4 shrink-0 text-[var(--krakye-purple)]" />
            )}
            <p className="text-sm text-[var(--krakye-text)]">
              <span className="font-semibold tabular-nums">
                {counts.recorded} of {counts.total}
              </span>{' '}
              <span className="text-[var(--krakye-muted)]">registers taken {when}</span>
            </p>
            <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-gray-100 sm:block">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
            </div>
          </div>

            <ChipScroller>
              {(data?.classes ?? []).map((register) => {
                const label = (
                  <>
                    {register.name}
                    {register.status === 'partial' ? ` · ${register.marked}/${register.enrolled}` : ''}
                  </>
                );
                const reminder = register.lastReminder;
                const title = [
                  register.status === 'recorded'
                    ? `Recorded${register.lastMarkedAt ? ` at ${timeLabel(register.lastMarkedAt)}` : ''}: ${register.present + register.late} present, ${register.absent} absent`
                    : STATUS_STYLES[register.status].label,
                  register.teacher ? `Class teacher: ${register.teacher.name}` : 'No class teacher assigned',
                  reminder
                    ? `Reminded ${timeLabel(reminder.at)}${reminder.phonesReached === 0 ? ' (not delivered: notifications are off)' : ''}`
                    : null,
                ]
                  .filter(Boolean)
                  .join('. ');
                const className = `shrink-0 whitespace-nowrap cursor-pointer rounded-full px-2 py-px text-[10px] font-semibold leading-4 ring-1 ring-transparent transition hover:shadow-sm ${STATUS_STYLES[register.status].pill}`;
                return onOpenClass && date ? (
                  <button
                    key={register.classSectionId}
                    type="button"
                    title={title}
                    onClick={() => onOpenClass(register.classSectionId, date)}
                    className={className}
                  >
                    {label}
                  </button>
                ) : (
                  <Link
                    key={register.classSectionId}
                    href={`/dashboard/attendance?classId=${register.classSectionId}&date=${date}`}
                    title={title}
                    className={className}
                  >
                    {label}
                  </Link>
                );
              })}
            </ChipScroller>

          <div className="ml-auto flex items-center gap-1.5">
            {counts.remindable.length > 0 ? (
              <button
                type="button"
                onClick={() => void remind()}
                disabled={sending !== null}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--krakye-purple)] px-3 py-1 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                <BellRing className="h-3 w-3" />
                {sending === 'all' ? 'Sending…' : 'Remind All'}
              </button>
            ) : null}
            {summary ? (
              <Link
                href="/dashboard/attendance"
                className="cursor-pointer rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)]"
              >
                View
              </Link>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
