'use client';

import {
  ArrowRight,
  Award,
  Banknote,
  Cake,
  CalendarDays,
  GraduationCap,
  MoreVertical,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useAdmin } from '@/lib/admin-context';
import {
  getAcademicEvents,
  getAcademicYears,
  getClassAttendance,
  getClasses,
  getEnrollments,
  getFeeSummary,
  getMembers,
  getStudents,
  type AcademicEvent,
  type AcademicYear,
  type ClassSection,
  type Enrollment,
  type SchoolMember,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

export default function DashboardPage() {
  const router = useRouter();
  const { bootstrap } = useAdmin();
  const [searchQuery, setSearchQuery] = useState('');

  const [currentYear, setCurrentYear] = useState<AcademicYear | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [events, setEvents] = useState<AcademicEvent[]>([]);
  const [feeCollected, setFeeCollected] = useState<number>(0);
  const [attendanceTotals, setAttendanceTotals] = useState({
    total: 0,
    present: 0,
    absent: 0,
    excused: 0,
  });

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !bootstrap) return;

    let cancelled = false;
    async function loadDashboard() {
      try {
        const [yrRes, stuRes, teachRes] = await Promise.allSettled([
          getAcademicYears(token!),
          getStudents(token!),
          getMembers(token!, 'teacher'),
        ]);

        if (cancelled) return;

        const yearsList = yrRes.status === 'fulfilled' ? yrRes.value.academicYears : [];
        const activeYr = yearsList.find((y) => y.isCurrent) ?? yearsList[0] ?? null;
        setCurrentYear(activeYr);

        if (stuRes.status === 'fulfilled') setStudents(stuRes.value.students);
        if (teachRes.status === 'fulfilled') setTeachers(teachRes.value.members);

        const yearId = activeYr?._id;
        const [clsRes, enrRes, evRes, feeRes] = await Promise.allSettled([
          getClasses(token!, yearId ? { academicYearId: yearId } : undefined),
          getEnrollments(token!, yearId ? { academicYearId: yearId } : undefined),
          getAcademicEvents(token!, yearId),
          getFeeSummary(token!, yearId),
        ]);

        if (cancelled) return;

        const classList = clsRes.status === 'fulfilled' ? clsRes.value.classes : [];
        setClasses(classList);
        if (enrRes.status === 'fulfilled') setEnrollments(enrRes.value.enrollments);
        if (evRes.status === 'fulfilled') setEvents(evRes.value.events);
        if (feeRes.status === 'fulfilled') setFeeCollected(feeRes.value.totals.totalPaid);

        // Today's attendance across active classes
        if (classList.length > 0) {
          const today = new Date().toISOString().slice(0, 10);
          const attResults = await Promise.allSettled(
            classList.slice(0, 12).map((c) => getClassAttendance(token!, c._id, today, 'daily')),
          );
          if (cancelled) return;
          let total = 0;
          let present = 0;
          let absent = 0;
          let excused = 0;
          for (const r of attResults) {
            if (r.status === 'fulfilled') {
              total += r.value.summary.total;
              present += r.value.summary.present + r.value.summary.late;
              absent += r.value.summary.absent;
              excused += r.value.summary.excused;
            }
          }
          setAttendanceTotals({ total, present, absent, excused });
        }
      } catch {
        // Keep graceful empty states on error
      }
    }

    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, [bootstrap]);

  const studentById = useMemo(() => new Map(students.map((s) => [s._id, s])), [students]);
  const classById = useMemo(() => new Map(classes.map((c) => [c._id, c])), [classes]);

  const activeEnrolledCount = useMemo(
    () => enrollments.filter((e) => e.status === 'enrolled').length,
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

  const birthdayStudents = useMemo(() => {
    const currentMonth = new Date().getMonth();
    return students
      .filter((s) => {
        if (!s.dateOfBirth) return false;
        const d = new Date(s.dateOfBirth);
        return !Number.isNaN(d.getTime()) && d.getMonth() === currentMonth;
      })
      .slice(0, 3);
  }, [students]);

  const upcomingEvents = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return events.filter((ev) => ev.startDate.slice(0, 10) >= today).slice(0, 3);
  }, [events]);

  if (!bootstrap) return null;

  const attTotal = attendanceTotals.total;
  const presentPct = attTotal > 0 ? Math.round((attendanceTotals.present / attTotal) * 100) : 0;
  const absentPct = attTotal > 0 ? Math.round((attendanceTotals.absent / attTotal) * 100) : 0;
  const excusedPct = attTotal > 0 ? Math.max(0, 100 - presentPct - absentPct) : 0;

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const presentDash = (presentPct / 100) * circumference;
  const absentDash = (absentPct / 100) * circumference;
  const excusedDash = (excusedPct / 100) * circumference;

  const currency = bootstrap.school.settings.currency || 'GHS';
  const displayedStudentCount = activeEnrolledCount > 0 ? activeEnrolledCount : students.length;

  return (
    <div className="w-full space-y-6">
      {/* Main Top Grid: Left (Banner + 3 KPI Cards) | Right (Tall Attendance Donut Card) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 8 Columns */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Banner */}
          <section className="h-[210px] sm:h-[225px] rounded-3xl px-8 sm:px-10 py-8 text-white bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] relative overflow-hidden shadow-sm flex items-center">
            <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
            <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />

            <div className="relative z-10 max-w-md space-y-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
                Welcome back, {bootstrap.user.firstName}
              </h1>
              <p className="text-sm sm:text-base text-purple-100/95 leading-relaxed">
                {currentYear
                  ? `${currentYear.name} · Executive snapshot of enrollment, attendance, and school highlights.`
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/students-banner.jpg"
                alt="Students illustration"
                className="h-[430px] sm:h-[480px] w-auto object-cover object-top mix-blend-lighten -mt-4"
              />
            </div>
          </section>

          {/* 3 Clean Horizontal KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            <Link
              href="/dashboard/people/students"
              className="bg-[var(--krakye-surface)] rounded-2xl p-5 border border-[var(--krakye-border)]/70 hover:border-[var(--krakye-purple)]/40 shadow-sm flex flex-col justify-between transition"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center shrink-0">
                  <GraduationCap className="w-5 h-5" strokeWidth={1.8} />
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-[var(--krakye-text)] tabular-nums">
                    {displayedStudentCount}
                  </span>
                  <span className="text-[11px] text-[var(--krakye-muted)]">
                    {activeEnrolledCount > 0 ? 'Enrolled' : 'Total'}
                  </span>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-sm font-bold text-[var(--krakye-text)]">Students</p>
                <p className="text-xs text-[var(--krakye-muted)] mt-1 leading-relaxed">
                  {classes.length} active class{classes.length === 1 ? '' : 'es'} in directory.
                </p>
              </div>
            </Link>

            <Link
              href="/dashboard/people/teachers"
              className="bg-[var(--krakye-surface)] rounded-2xl p-5 border border-[var(--krakye-border)]/70 hover:border-[var(--krakye-purple)]/40 shadow-sm flex flex-col justify-between transition"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-[var(--krakye-amber)] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" strokeWidth={1.8} />
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-[var(--krakye-text)] tabular-nums">
                    {activeTeachersCount}
                  </span>
                  <span className="text-[11px] text-[var(--krakye-muted)]">Active</span>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-sm font-bold text-[var(--krakye-text)]">Teachers</p>
                <p className="text-xs text-[var(--krakye-muted)] mt-1 leading-relaxed">
                  Faculty members assigned to classes.
                </p>
              </div>
            </Link>

            <Link
              href="/dashboard/fees"
              className="bg-[var(--krakye-surface)] rounded-2xl p-5 border border-[var(--krakye-border)]/70 hover:border-[var(--krakye-purple)]/40 shadow-sm flex flex-col justify-between transition"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" strokeWidth={1.8} />
                </div>
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="text-xl font-bold text-[var(--krakye-text)] truncate tabular-nums">
                    {currency} {feeCollected.toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="mt-4">
                <p className="text-sm font-bold text-[var(--krakye-text)]">Fee Collection</p>
                <p className="text-xs text-[var(--krakye-muted)] mt-1 leading-relaxed">
                  Payments recorded against invoices.
                </p>
              </div>
            </Link>
          </section>
        </div>

        {/* Right 4 Columns: Tall Attendance Donut Card */}
        <section className="lg:col-span-4 bg-[var(--krakye-surface)] rounded-3xl p-6 sm:p-7 border border-[var(--krakye-border)]/70 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[var(--krakye-text)]">Today&apos;s Attendance</h2>
            <Link
              href="/dashboard/attendance"
              aria-label="Open attendance"
              className="p-1.5 rounded-lg text-[var(--krakye-muted)] hover:bg-[var(--krakye-tint)] transition"
            >
              <MoreVertical className="w-4 h-4" />
            </Link>
          </div>

          <div className="relative flex items-center justify-center my-6">
            <svg className="w-52 h-52 -rotate-90 overflow-visible" viewBox="0 0 160 160">
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="#F3F4F6"
                strokeWidth="18"
              />
              {excusedPct > 0 && (
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke="#E5E7EB"
                  strokeWidth="14"
                  strokeDasharray={`${excusedDash} ${circumference}`}
                  strokeDashoffset={-(presentDash + absentDash)}
                  strokeLinecap="butt"
                />
              )}
              {absentPct > 0 && (
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke="#F5A623"
                  strokeWidth="20"
                  strokeDasharray={`${absentDash} ${circumference}`}
                  strokeDashoffset={-presentDash}
                  strokeLinecap="butt"
                />
              )}
              {presentPct > 0 && (
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke="#7C3AED"
                  strokeWidth="26"
                  strokeDasharray={`${presentDash} ${circumference}`}
                  strokeLinecap="butt"
                />
              )}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-bold text-[var(--krakye-text)] tabular-nums">
                {attTotal}
              </span>
              <span className="text-xs text-[var(--krakye-muted)]">Marked Today</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs pt-2">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--krakye-purple)]" />
              <span className="text-[var(--krakye-muted)]">Present</span>
              <span className="font-bold text-[var(--krakye-text)]">{presentPct}%</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--krakye-amber)]" />
              <span className="text-[var(--krakye-muted)]">Absent</span>
              <span className="font-bold text-[var(--krakye-text)]">{absentPct}%</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-gray-200 border border-gray-300" />
              <span className="text-[var(--krakye-muted)]">Excused</span>
              <span className="font-bold text-[var(--krakye-text)]">{excusedPct}%</span>
            </div>
          </div>
        </section>
      </div>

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

          {filteredEnrollments.length === 0 ? (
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
                              <img
                                src={st.photoUrl}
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

            {birthdayStudents.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-5 rounded-2xl bg-[var(--krakye-bg)]/45 border border-dashed border-[var(--krakye-border)]">
                <Cake className="w-5 h-5 text-[var(--krakye-purple)]/60 mb-1.5" strokeWidth={1.6} />
                <p className="text-xs font-semibold text-[var(--krakye-text)]">
                  No birthdays this month
                </p>
                <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
                  Student celebrations will show here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {birthdayStudents.map((st) => (
                  <Link
                    key={st._id}
                    href={`/dashboard/people/students/${st._id}`}
                    className="flex items-center justify-between rounded-xl bg-[var(--krakye-bg)]/60 px-3 py-2 text-xs hover:bg-[var(--krakye-tint)]/45 transition"
                  >
                    <span className="font-semibold text-[var(--krakye-text)]">
                      {st.firstName} {st.lastName}
                    </span>
                    <span className="text-[var(--krakye-muted)]">
                      {st.dateOfBirth
                        ? new Date(st.dateOfBirth).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })
                        : ''}
                    </span>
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
                Upcoming
              </span>
            </div>

            {upcomingEvents.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-5 rounded-2xl bg-[var(--krakye-bg)]/45 border border-dashed border-[var(--krakye-border)]">
                <Award className="w-5 h-5 text-[var(--krakye-amber)]/70 mb-1.5" strokeWidth={1.6} />
                <p className="text-xs font-semibold text-[var(--krakye-text)]">
                  No upcoming key dates
                </p>
                <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
                  Academic calendar events will show here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {upcomingEvents.map((ev) => (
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
