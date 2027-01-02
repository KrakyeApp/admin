'use client';

import {
  ArrowRight,
  Award,
  Banknote,
  Cake,
  CalendarDays,
  GraduationCap,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { KpiCard } from '@/components/kpi-card';
import { Skeleton } from '@/components/skeleton';
import { ClassRegistersPanel } from '@/components/attendance/class-registers-panel';
import { TermAttendanceCard } from '@/components/attendance/term-attendance-card';
import { TodayAttendanceCard } from '@/components/attendance/today-attendance-card';
import { useAdmin } from '@/lib/admin-context';
import { usePeriod } from '@/lib/period-context';
import {
  getAcademicEvents,
  getClasses,
  getEnrollments,
  getFeeSummary,
  getMembers,
  getStudents,
  type AcademicEvent,
  type ClassSection,
  type Enrollment,
  type SchoolMember,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';

export default function DashboardPage() {
  const router = useRouter();
  const { bootstrap } = useAdmin();
  const { year, term, isCurrent, ready: periodReady } = usePeriod();
  const yearId = year?._id;
  const termId = term?._id;
  const [searchQuery, setSearchQuery] = useState('');

  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [events, setEvents] = useState<AcademicEvent[]>([]);
  const [feeCollected, setFeeCollected] = useState<number>(0);
  // What has arrived: people (students, teachers) and the chosen term's figures.
  // Until then the page shows placeholders, not zeros or a first guess.
  const [peopleLoaded, setPeopleLoaded] = useState(false);
  const [loadedPeriod, setLoadedPeriod] = useState<string | null>(null);
  const periodKey = `${yearId ?? ''}:${termId ?? ''}`;
  const yearLoaded = loadedPeriod === periodKey;

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !bootstrap) return;
    let cancelled = false;
    void Promise.allSettled([getStudents(token), getMembers(token, 'teacher')]).then(([stuRes, teachRes]) => {
      if (cancelled) return;
      if (stuRes.status === 'fulfilled') setStudents(stuRes.value.students);
      if (teachRes.status === 'fulfilled') setTeachers(teachRes.value.members);
      setPeopleLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [bootstrap]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !bootstrap || !periodReady) return;
    let cancelled = false;
    const inYear = yearId ? { academicYearId: yearId } : undefined;
    void Promise.allSettled([
      getClasses(token, inYear),
      getEnrollments(token, inYear),
      getAcademicEvents(token, yearId),
      getFeeSummary(token, { academicYearId: yearId, termId }),
    ]).then(([clsRes, enrRes, evRes, feeRes]) => {
      if (cancelled) return;
      // Anything that failed is left empty rather than showing another term's figures.
      setClasses(clsRes.status === 'fulfilled' ? clsRes.value.classes : []);
      setEnrollments(enrRes.status === 'fulfilled' ? enrRes.value.enrollments : []);
      setEvents(evRes.status === 'fulfilled' ? evRes.value.events : []);
      setFeeCollected(feeRes.status === 'fulfilled' ? feeRes.value.totals.totalPaid : 0);
      setLoadedPeriod(periodKey);
    });
    return () => {
      cancelled = true;
    };
  }, [bootstrap, periodReady, yearId, termId, periodKey]);

  const studentById = useMemo(() => new Map(students.map((s) => [s._id, s])), [students]);
  const classById = useMemo(() => new Map(classes.map((c) => [c._id, c])), [classes]);

  const activeEnrolledCount = useMemo(
    // A finished year's last classes have graduated, but they were in school that year.
    () => enrollments.filter((e) => e.status === 'enrolled' || e.status === 'graduated').length,
    [enrollments],
  );
  const activeTeachersCount = useMemo(
    () => teachers.filter((t) => t.status === 'active').length,
    [teachers],
  );

  const filteredEnrollments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...enrollments]
      .sort((a, b) => b.enrolledAt.localeCompare(a.enrolledAt))
      .filter((e) => {
        if (!q) return true;
        const st = studentById.get(e.studentId);
        if (!st) return false;
        return `${st.firstName} ${st.lastName} ${st.studentNumber}`.toLowerCase().includes(q);
      })
      .slice(0, 6);
  }, [enrollments, searchQuery, studentById]);

  // This month's birthdays, students and active teachers together, in date order. Dates of birth
  // are calendar dates, so they are read as written (no time zone shift).
  const birthdays = useMemo(() => {
    const now = new Date();
    const month = now.getMonth() + 1;
    const today = now.getDate();
    const people: BirthdayPerson[] = [
      ...students.map((st) => ({
        id: st._id,
        name: `${st.firstName} ${st.lastName}`.trim(),
        photoUrl: st.photoUrl,
        dateOfBirth: st.dateOfBirth,
        role: 'Student' as const,
        href: `/dashboard/people/students/${st._id}`,
      })),
      ...teachers
        .filter((t) => t.status === 'active')
        .map((t) => ({
          id: t.userId,
          name: `${t.firstName} ${t.lastName}`.trim(),
          photoUrl: t.photoUrl,
          dateOfBirth: t.dateOfBirth,
          role: 'Teacher' as const,
          href: `/dashboard/people/teachers/${t.userId}`,
        })),
    ];
    return people
      .flatMap((person) => {
        const match = person.dateOfBirth?.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!match || Number(match[2]) !== month) return [];
        const day = Number(match[3]);
        const date = new Date(2000, month - 1, day);
        return [{
          ...person,
          day,
          isToday: day === today,
          dateLabel: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        }];
      })
      // Pick the four that matter most (today's, then the ones still to come, then past ones)…
      .sort((a, b) => {
        const rank = (d: number) => (d === today ? 0 : d > today ? 1 : 2);
        return rank(a.day) - rank(b.day) || a.day - b.day || a.name.localeCompare(b.name);
      })
      .slice(0, 4)
      // …then show them in date order.
      .sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
  }, [students, teachers]);

  // The current term shows what is still to come; any other term shows its own dates.
  const keyDates = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const from = isCurrent || !term ? today : term.startDate.slice(0, 10);
    const to = isCurrent || !term ? null : term.endDate.slice(0, 10);
    return events
      .filter((ev) => ev.startDate.slice(0, 10) >= from && (!to || ev.startDate.slice(0, 10) <= to))
      .slice(0, 3);
  }, [events, isCurrent, term]);

  if (!bootstrap) return null;

  const currency = bootstrap.school.settings.currency || 'GHS';
  // Only the current term can fall back to everyone on the books: a past year has just its own pupils.
  const showAllStudents = activeEnrolledCount === 0 && isCurrent;
  const displayedStudentCount = showAllStudents ? students.length : activeEnrolledCount;

  return (
    <div className="w-full space-y-6">
      {/* Main Top Grid: Left (Banner + 3 KPI Cards) | Right (Tall Attendance Donut Card) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 8 Columns */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Banner */}
          <section className="h-[210px] sm:h-[225px] rounded-3xl px-8 sm:px-10 py-8 text-white bg-[var(--krakye-purple-deep)] relative krakye-brand-banner krakye-home-banner overflow-hidden shadow-sm flex items-center">
            <div className="relative z-10 max-w-md space-y-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
                Welcome back, {bootstrap.user.firstName}
              </h1>
              <p className="text-sm sm:text-base text-purple-100/95 leading-relaxed">
                {year
                  ? `${year.name} · Executive snapshot of enrollment, attendance, and school highlights.`
                  : "Here's an executive snapshot of enrollment, attendance, and daily school highlights."}
              </p>
            </div>

            <div
              className="hidden sm:flex items-start justify-end absolute -right-6 top-0 bottom-0 pointer-events-none"
              style={{
                WebkitMaskImage:
                  'linear-gradient(to right, transparent 0%, black 28%, black 88%, transparent 100%)',
                maskImage:
                  'linear-gradient(to right, transparent 0%, black 28%, black 88%, transparent 100%)',
              }}
            >
              <img
                src="/images/students-banner.jpg"
                alt="Students illustration"
                className="h-[430px] sm:h-[480px] w-auto object-cover object-top mix-blend-lighten -mt-4"
              />
            </div>
          </section>

          {/* Teacher-dashboard KPI pattern */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            <KpiCard
              label="Students"
              value={displayedStudentCount}
              icon={<GraduationCap />}
              href="/dashboard/people/students"
              loading={!peopleLoaded || !yearLoaded}
              description={`${showAllStudents ? 'Total' : 'Enrolled'} · ${classes.length} ${isCurrent ? 'active ' : ''}class${classes.length === 1 ? '' : 'es'}`}
              className="min-w-0"
            />
            <KpiCard
              label="Teachers"
              value={activeTeachersCount}
              icon={<Users />}
              accent="amber"
              href="/dashboard/people/teachers"
              loading={!peopleLoaded}
              description="Active faculty members"
              className="min-w-0"
            />
            <KpiCard
              label="Fee collection"
              value={`${currency} ${feeCollected.toLocaleString()}`}
              icon={<Banknote />}
              accent="blue"
              href="/dashboard/fees"
              loading={!yearLoaded}
              description={term ? "Paid toward this term's fees" : 'Payments recorded against invoices'}
              valueClassName="text-xl"
              className="min-w-0"
            />
          </section>
        </div>

        {/* Right 4 Columns: today's attendance, or the whole term's when it isn't the current one */}
        {isCurrent || !term ? (
          <TodayAttendanceCard teachers={teachers} teachersLoaded={peopleLoaded} />
        ) : (
          <TermAttendanceCard key={term._id} term={term} />
        )}
      </div>

      {/* Today's class registers: which classes still need to take attendance */}
      {isCurrent ? <ClassRegistersPanel variant="summary" /> : null}

      {/* Bottom Grid: Recent Enrollments (8 cols) | Birthdays & Key Dates (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Recent Enrollments */}
        <section className="lg:col-span-8 bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-sm flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <h2 className="text-base font-bold text-[var(--krakye-text)]">Recent Enrollments</h2>
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-[var(--krakye-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or ID"
                className="w-full pl-4 pr-9 py-2 text-xs rounded-full bg-[var(--krakye-bg)] border border-transparent focus:border-[var(--krakye-purple)]/40 focus:bg-white focus:outline-none transition"
              />
            </div>
          </div>

          {!peopleLoaded || !yearLoaded ? (
            <div className="space-y-3" aria-label="Loading recent enrollments">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="flex items-center gap-3 px-1">
                  <Skeleton className="h-8 w-8 rounded-full shrink-0" />
                  <Skeleton className="h-3.5 flex-1 max-w-[12rem]" />
                  <Skeleton className="h-3 w-16 ml-auto" />
                  <Skeleton className="h-3 w-14" />
                </div>
              ))}
            </div>
          ) : filteredEnrollments.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 rounded-2xl bg-[var(--krakye-bg)]/45 border border-dashed border-[var(--krakye-border)]">
              <div className="w-12 h-12 rounded-2xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center mb-3">
                <UserPlus className="w-6 h-6" strokeWidth={1.6} />
              </div>
              <p className="text-sm font-bold text-[var(--krakye-text)]">No enrollments yet</p>
              <p className="text-xs text-[var(--krakye-muted)] mt-1 max-w-xs leading-relaxed">
                Once you set up your academic years, classes, and students, recent enrollments will
                appear here.
              </p>
              <Link
                href="/dashboard/admissions"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
              >
                Go to Admissions
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-gray-200/70">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F3F4F6]/80 border-b border-gray-200/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--krakye-muted)]">
                    <th className="py-2.5 px-3.5">Student</th>
                    <th className="py-2.5 px-3.5">ID</th>
                    <th className="py-2.5 px-3.5">Class</th>
                    <th className="py-2.5 px-3.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredEnrollments.map((enr) => {
                    const st = studentById.get(enr.studentId);
                    const cls = classById.get(enr.classSectionId);
                    const initials = st
                      ? `${st.firstName[0] ?? ''}${st.lastName[0] ?? ''}`.toUpperCase()
                      : '?';
                    return (
                      <tr
                        key={enr._id}
                        onClick={() => router.push(`/dashboard/people/students/${enr.studentId}`)}
                        className="hover:bg-[#F3F4F6]/60 transition group cursor-pointer"
                      >
                        <td className="py-2.5 px-3">
                          <Link
                            href={`/dashboard/people/students/${enr.studentId}`}
                            className="flex items-center gap-3 min-w-0"
                          >
                            {st?.photoUrl ? (
                              <NextImage
                                src={st.photoUrl} width={32} height={32} unoptimized={!canOptimizeImage(st.photoUrl)}
                                alt={`${st.firstName} ${st.lastName}`}
                                className="w-8 h-8 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <span className="w-8 h-8 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-bold flex items-center justify-center shrink-0">
                                {initials}
                              </span>
                            )}
                            <span className="text-sm font-semibold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] truncate transition">
                              {st ? `${st.firstName} ${st.lastName}` : enr.studentId}
                            </span>
                          </Link>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[var(--krakye-muted)] tabular-nums whitespace-nowrap">
                          {st?.studentNumber ?? '—'}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[var(--krakye-text)] whitespace-nowrap">
                          {cls?.name ?? 'Class'}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold capitalize">
                            {enr.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Birthdays & Upcoming Key Dates */}
        <section className="lg:col-span-4 bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-sm flex flex-col justify-between gap-5 relative overflow-hidden">
          <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-[var(--krakye-tint)]/80 pointer-events-none" />

          {/* Top: Birthdays */}
          <div className="relative z-10 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Cake className="w-4 h-4 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">Birthdays</h2>
              </div>
              <span className="text-[11px] font-semibold text-[var(--krakye-purple)] bg-[var(--krakye-tint)] px-2.5 py-0.5 rounded-full">
                This Month
              </span>
            </div>

            {!peopleLoaded ? (
              <div className="grid grid-cols-2 gap-2">
                {[0, 1].map((index) => (
                  <div key={index} className="flex flex-col items-center gap-1.5 rounded-2xl bg-[var(--krakye-bg)]/60 px-2 pt-3 pb-2.5">
                    <Skeleton className="h-16 w-16 rounded-full" />
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-2.5 w-12" />
                  </div>
                ))}
              </div>
            ) : birthdays.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-5 rounded-2xl bg-[var(--krakye-bg)]/45 border border-dashed border-[var(--krakye-border)]">
                <Cake className="w-5 h-5 text-[var(--krakye-purple)]/60 mb-1.5" strokeWidth={1.6} />
                <p className="text-xs font-semibold text-[var(--krakye-text)]">
                  No birthdays this month
                </p>
                <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
                  Student and teacher birthdays will show here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {birthdays.map((person) => (
                  <Link
                    key={`${person.role}-${person.id}`}
                    href={person.href}
                    className={`flex flex-col items-center gap-1 rounded-2xl px-2 pt-3 pb-2.5 text-center transition ${
                      person.isToday
                        ? 'bg-[var(--krakye-tint)] ring-1 ring-[var(--krakye-purple)]/25 hover:bg-[var(--krakye-tint)]/80'
                        : 'bg-[var(--krakye-bg)]/60 hover:bg-[var(--krakye-tint)]/45'
                    }`}
                  >
                    <BirthdayAvatar name={person.name} photoUrl={person.photoUrl} highlight={person.isToday} />
                    <span className="mt-1 w-full truncate text-xs font-semibold text-[var(--krakye-text)]">{person.name}</span>
                    {person.isToday ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--krakye-purple)] px-2 py-0.5 text-[10px] font-semibold text-white">
                        <Cake className="w-3 h-3" />
                        Today
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-[var(--krakye-text)]/80">{person.dateLabel}</span>
                    )}
                    <span className="text-[10px] text-[var(--krakye-muted)]">{person.role}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="relative z-10 border-t border-[var(--krakye-border)]/70" />

          {/* Bottom: Upcoming Key Dates */}
          <div className="relative z-10 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[var(--krakye-amber)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">Key Dates</h2>
              </div>
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full">
                {isCurrent || !term ? 'Upcoming' : 'This Term'}
              </span>
            </div>

            {!yearLoaded ? (
              <div className="space-y-2">
                <Skeleton className="h-8 w-full rounded-xl" />
                <Skeleton className="h-8 w-full rounded-xl" />
              </div>
            ) : keyDates.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-5 rounded-2xl bg-[var(--krakye-bg)]/45 border border-dashed border-[var(--krakye-border)]">
                <Award className="w-5 h-5 text-[var(--krakye-amber)]/70 mb-1.5" strokeWidth={1.6} />
                <p className="text-xs font-semibold text-[var(--krakye-text)]">
                  {isCurrent || !term ? 'No upcoming key dates' : `No key dates in ${term.name}`}
                </p>
                <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
                  Academic calendar events will show here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {keyDates.map((ev) => (
                  <div
                    key={ev._id}
                    className="flex items-center justify-between rounded-xl bg-[var(--krakye-bg)]/60 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[var(--krakye-text)] truncate">
                      {ev.title}
                    </span>
                    <span className="text-[var(--krakye-muted)] shrink-0">
                      {new Date(ev.startDate).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

interface BirthdayPerson {
  id: string;
  name: string;
  photoUrl?: string;
  dateOfBirth?: string;
  role: 'Student' | 'Teacher';
  href: string;
}

/** The person's photo, large, or their initials on a soft circle when there is none. */
function BirthdayAvatar({ name, photoUrl, highlight }: { name: string; photoUrl?: string; highlight: boolean }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  const ring = highlight ? 'ring-[3px] ring-[var(--krakye-purple)]' : 'ring-2 ring-[var(--krakye-surface)]';
  return photoUrl ? (
    <NextImage src={photoUrl} width={64} height={64} unoptimized={!canOptimizeImage(photoUrl)} alt={name} className={`w-16 h-16 rounded-full object-cover shrink-0 ${ring}`} />
  ) : (
    <span className={`w-16 h-16 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-lg font-bold flex items-center justify-center shrink-0 ${ring}`}>
      {initials || '?'}
    </span>
  );
}
