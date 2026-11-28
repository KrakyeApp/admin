'use client';

import {
  AlertCircle,
  CalendarCheck,
  Check,
  ChevronDown,
  Clock,
  GraduationCap,
  Loader2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DatePicker } from '@/components/date-picker';
import {
  getAcademicYears,
  getClassAttendance,
  getClassRoster,
  getClasses,
  getMembers,
  getTeacherAttendance,
  markClassAttendance,
  markTeacherAttendance,
  type AcademicYear,
  type AttendanceSession,
  type AttendanceStatus,
  type ClassRosterItem,
  type ClassSection,
  type SchoolMember,
  type StudentAttendanceRecord,
  type TeacherAttendanceRecord,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type Tab = 'students' | 'teachers';

const STATUS_OPTIONS: {
  value: AttendanceStatus;
  label: string;
  activeClass: string;
  dotClass: string;
  icon: React.ReactNode;
}[] = [
  {
    value: 'present',
    label: 'Present',
    activeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    icon: <Check className="w-3.5 h-3.5" />,
  },
  {
    value: 'absent',
    label: 'Absent',
    activeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
    icon: <X className="w-3.5 h-3.5" />,
  },
  {
    value: 'late',
    label: 'Late',
    activeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
    icon: <Clock className="w-3.5 h-3.5" />,
  },
  {
    value: 'excused',
    label: 'Excused',
    activeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-500',
    icon: <AlertCircle className="w-3.5 h-3.5" />,
  },
];

const SESSION_OPTIONS: { value: AttendanceSession; label: string }[] = [
  { value: 'daily', label: 'Full Day' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
];

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

function SummaryStat({
  label,
  value,
  dotClass,
}: {
  label: string;
  value: number;
  dotClass: string;
}) {
  return (
    <div className="bg-[var(--krakye-surface)] rounded-2xl px-4 py-3.5 border border-[var(--krakye-border)]/70 shadow-xs flex items-center justify-between">
      <div>
        <p className="text-[11px] font-semibold text-[var(--krakye-muted)] uppercase tracking-wide">
          {label}
        </p>
        <p className="text-2xl font-bold text-[var(--krakye-text)] mt-0.5">{value}</p>
      </div>
      <span className={`w-2.5 h-2.5 rounded-full ${dotClass}`} />
    </div>
  );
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

function StudentAttendanceTab({ academicYearId }: { academicYearId: string }) {
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [date, setDate] = useState(todayString());
  const [session, setSession] = useState<AttendanceSession>('daily');
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !academicYearId) {
      Promise.resolve().then(() => {
        setClasses([]);
        setSelectedClassId('');
        setLoadingClasses(false);
      });
      return;
    }
    Promise.resolve().then(() => {
      setLoadingClasses(true);
      getClasses(token, { academicYearId })
        .then(({ classes: cls }) => {
          setClasses(cls);
          setSelectedClassId(cls[0]?._id ?? '');
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoadingClasses(false));
    });
  }, [academicYearId]);

  const loadRoster = useCallback(async () => {
    if (!selectedClassId || !date) {
      setRows([]);
      return;
    }
    const token = getAccessToken();
    if (!token) return;
    setLoadingRoster(true);
    setError(null);
    try {
      const [rosterRes, attendanceRes] = await Promise.allSettled([
        getClassRoster(token, selectedClassId),
        getClassAttendance(token, selectedClassId, date, session),
      ]);

      const roster: ClassRosterItem[] =
        rosterRes.status === 'fulfilled' ? rosterRes.value.roster : [];
      const existingRecords: StudentAttendanceRecord[] =
        attendanceRes.status === 'fulfilled' ? attendanceRes.value.records : [];

      const getRecordStudentId = (r: StudentAttendanceRecord) =>
        typeof r.studentId === 'string' ? r.studentId : r.studentId._id;
      const recordMap = new Map(existingRecords.map((r) => [getRecordStudentId(r), r]));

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
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load roster');
    } finally {
      setLoadingRoster(false);
    }
  }, [selectedClassId, date, session]);

  useEffect(() => {
    void Promise.resolve().then(() => loadRoster());
  }, [loadRoster]);

  const setAllStatus = (status: AttendanceStatus) => {
    setRows((prev) => prev.map((r) => ({ ...r, status })));
  };

  const updateRow = (studentId: string, field: keyof StudentRow, value: string) => {
    setRows((prev) => prev.map((r) => (r.studentId === studentId ? { ...r, [field]: value } : r)));
  };

  const summary = useMemo(() => {
    const counts = { total: rows.length, present: 0, absent: 0, late: 0, excused: 0 };
    for (const r of rows) {
      if (r.status in counts) counts[r.status as keyof typeof counts]++;
    }
    return counts;
  }, [rows]);

  const handleSave = async () => {
    if (!selectedClassId || !date || rows.length === 0) return;
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    setSuccess(false);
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
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="bg-[var(--krakye-surface)] rounded-3xl p-5 border border-[var(--krakye-border)]/70 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5 uppercase tracking-wide">
              Class
            </label>
            <div className="relative">
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                disabled={loadingClasses}
                className="w-full appearance-none bg-[var(--krakye-tint)]/40 border border-[var(--krakye-border)] rounded-xl px-3 py-2.5 text-xs font-semibold text-[var(--krakye-text)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20 pr-8"
              >
                <option value="">— Select a class —</option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5 uppercase tracking-wide">
              Date
            </label>
            <DatePicker value={date} onChange={setDate} placeholder="Select date" />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5 uppercase tracking-wide">
              Session
            </label>
            <div className="flex gap-1.5 p-1 rounded-xl bg-gray-100/90 border border-gray-200/70">
              {SESSION_OPTIONS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setSession(s.value)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    session === s.value
                      ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Calm Summary Row */}
      {rows.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <SummaryStat label="Total" value={summary.total} dotClass="bg-[var(--krakye-purple)]" />
          <SummaryStat label="Present" value={summary.present} dotClass="bg-emerald-500" />
          <SummaryStat label="Absent" value={summary.absent} dotClass="bg-rose-500" />
          <SummaryStat
            label="Late / Excused"
            value={summary.late + summary.excused}
            dotClass="bg-amber-500"
          />
        </div>
      )}

      {/* Roster Table */}
      <div className="bg-[var(--krakye-surface)] rounded-3xl shadow-sm border border-[var(--krakye-border)]/70 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <h3 className="text-sm font-semibold text-[var(--krakye-text)]">
            {selectedClassId
              ? `${rows.length} student${rows.length !== 1 ? 's' : ''}`
              : 'Select a class to load roster'}
          </h3>
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--krakye-muted)] mr-1">Mark all:</span>
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setAllStatus(s.value)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-gray-200 bg-white text-gray-600 hover:border-[var(--krakye-purple)] hover:text-[var(--krakye-purple)] transition cursor-pointer"
                >
                  {s.icon} {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loadingRoster ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--krakye-purple)]" />
          </div>
        ) : !selectedClassId ? (
          <div className="text-center py-16">
            <GraduationCap className="w-9 h-9 mx-auto text-gray-300 mb-2" />
            <p className="text-sm text-gray-400">Select a class and date to begin</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16">
            <Users className="w-9 h-9 mx-auto text-gray-300 mb-2" />
            <p className="text-sm text-gray-400">No students enrolled in this class</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {rows.map((row, idx) => (
              <div
                key={row.studentId}
                className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-5 py-3 hover:bg-[var(--krakye-tint)]/30 transition-colors"
              >
                <span className="w-6 text-xs text-gray-400 font-medium text-right shrink-0">
                  {idx + 1}
                </span>

                {row.photoUrl ? (
                  <img
                    src={row.photoUrl}
                    alt={row.firstName}
                    className="w-9 h-9 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[var(--krakye-tint)] flex items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-[var(--krakye-purple)]">
                      {row.firstName[0]}
                      {row.lastName[0]}
                    </span>
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {row.firstName} {row.lastName}
                  </p>
                  <p className="text-[11px] font-mono text-gray-400">{row.studentNumber}</p>
                </div>

                <div className="flex gap-1.5 shrink-0">
                  {STATUS_OPTIONS.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => updateRow(row.studentId, 'status', s.value)}
                      title={s.label}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                        row.status === s.value
                          ? s.activeClass
                          : 'bg-gray-50 border-gray-200/80 text-gray-400 hover:text-gray-600 hover:bg-white'
                      }`}
                    >
                      {s.icon}
                      <span className="hidden md:inline">{s.label}</span>
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  placeholder="Remark..."
                  value={row.remarks}
                  onChange={(e) => updateRow(row.studentId, 'remarks', e.target.value)}
                  className="w-full sm:w-40 text-xs bg-gray-50 border border-gray-200 rounded-xl px-3 py-1.5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
                />
              </div>
            ))}
          </div>
        )}

        {rows.length > 0 && (
          <div className="flex items-center justify-between px-5 py-4 border-t border-gray-100 bg-gray-50/40">
            {error && <p className="text-xs text-red-500">{error}</p>}
            {success && (
              <p className="text-xs text-emerald-600 font-semibold">✓ Attendance saved!</p>
            )}
            {!error && !success && <span />}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition cursor-pointer shadow-sm"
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
  status: AttendanceStatus;
  checkInTime: string;
  remarks: string;
}

function TeacherAttendanceTab() {
  const [date, setDate] = useState(todayString());
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [rows, setRows] = useState<TeacherRow[]>([]);
  const [loadingTeachers, setLoadingTeachers] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    Promise.resolve().then(() => {
      setLoadingTeachers(true);
      getMembers(token, 'teacher')
        .then(({ members }) => setTeachers(members))
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoadingTeachers(false));
    });
  }, []);

  useEffect(() => {
    if (teachers.length === 0 || !date) return;
    const token = getAccessToken();
    if (!token) return;
    Promise.resolve().then(() => {
      setLoadingRecords(true);
      setError(null);
      getTeacherAttendance(token, date)
        .then(({ records }) => {
        const recordMap = new Map(
          (records as TeacherAttendanceRecord[]).map((r) => [
            typeof r.teacherUserId === 'string' ? r.teacherUserId : r.teacherUserId._id,
            r,
          ]),
        );
        setRows(
          teachers.map((t) => {
            const existing = recordMap.get(t.userId);
            return {
              userId: t.userId,
              membershipId: t.membershipId,
              firstName: t.firstName,
              lastName: t.lastName,
              email: t.email,
              photoUrl: t.photoUrl,
              status: existing?.status ?? 'present',
              checkInTime: existing?.checkInTime ?? '',
              remarks: existing?.remarks ?? '',
            };
          }),
        );
      })
      .catch(() => {
        setRows(
          teachers.map((t) => ({
            userId: t.userId,
            membershipId: t.membershipId,
            firstName: t.firstName,
            lastName: t.lastName,
            email: t.email,
            photoUrl: t.photoUrl,
            status: 'present',
            checkInTime: '',
            remarks: '',
          })),
        );
      })
      .finally(() => setLoadingRecords(false));
    });
  }, [teachers, date]);

  const setAllStatus = (status: AttendanceStatus) => {
    setRows((prev) => prev.map((r) => ({ ...r, status })));
  };

  const updateRow = (userId: string, field: keyof TeacherRow, value: string) => {
    setRows((prev) => prev.map((r) => (r.userId === userId ? { ...r, [field]: value } : r)));
  };

  const summary = useMemo(() => {
    const counts = { total: rows.length, present: 0, absent: 0, late: 0, excused: 0 };
    for (const r of rows) {
      if (r.status in counts) counts[r.status as keyof typeof counts]++;
    }
    return counts;
  }, [rows]);

  const handleSave = async () => {
    if (rows.length === 0 || !date) return;
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    setSuccess(false);
    try {
      await markTeacherAttendance(token, {
        date,
        records: rows.map((r) => ({
          teacherUserId: r.userId,
          status: r.status,
          checkInTime: r.checkInTime || undefined,
          remarks: r.remarks || undefined,
        })),
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  };

  const loading = loadingTeachers || loadingRecords;

  return (
    <div className="space-y-5">
      <div className="bg-[var(--krakye-surface)] rounded-3xl p-5 border border-[var(--krakye-border)]/70 shadow-sm">
        <div className="max-w-xs">
          <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1.5 uppercase tracking-wide">
            Date
          </label>
          <DatePicker value={date} onChange={setDate} placeholder="Select date" />
        </div>
      </div>

      {rows.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <SummaryStat label="Total" value={summary.total} dotClass="bg-[var(--krakye-purple)]" />
          <SummaryStat label="Present" value={summary.present} dotClass="bg-emerald-500" />
          <SummaryStat label="Absent" value={summary.absent} dotClass="bg-rose-500" />
          <SummaryStat
            label="Late / Excused"
            value={summary.late + summary.excused}
            dotClass="bg-amber-500"
          />
        </div>
      )}

      <div className="bg-[var(--krakye-surface)] rounded-3xl shadow-sm border border-[var(--krakye-border)]/70 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <h3 className="text-sm font-semibold text-[var(--krakye-text)]">
            {loading ? 'Loading…' : `${rows.length} teacher${rows.length !== 1 ? 's' : ''}`}
          </h3>
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--krakye-muted)] mr-1">Mark all:</span>
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setAllStatus(s.value)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-gray-200 bg-white text-gray-600 hover:border-[var(--krakye-purple)] hover:text-[var(--krakye-purple)] transition cursor-pointer"
                >
                  {s.icon} {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--krakye-purple)]" />
          </div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16">
            <Users className="w-9 h-9 mx-auto text-gray-300 mb-2" />
            <p className="text-sm text-gray-400">No teachers found in this school</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {rows.map((row, idx) => (
              <div
                key={row.userId}
                className="flex flex-wrap lg:flex-nowrap items-center gap-3 px-5 py-3 hover:bg-[var(--krakye-tint)]/30 transition-colors"
              >
                <span className="w-6 text-xs text-gray-400 font-medium text-right shrink-0">
                  {idx + 1}
                </span>

                {row.photoUrl ? (
                  <img
                    src={row.photoUrl}
                    alt={row.firstName}
                    className="w-9 h-9 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[var(--krakye-tint)] flex items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-[var(--krakye-purple)]">
                      {row.firstName[0]}
                      {row.lastName[0]}
                    </span>
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {row.firstName} {row.lastName}
                  </p>
                  {row.email && <p className="text-xs text-gray-400 truncate">{row.email}</p>}
                </div>

                <div className="flex gap-1.5 shrink-0">
                  {STATUS_OPTIONS.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => updateRow(row.userId, 'status', s.value)}
                      title={s.label}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                        row.status === s.value
                          ? s.activeClass
                          : 'bg-gray-50 border-gray-200/80 text-gray-400 hover:text-gray-600 hover:bg-white'
                      }`}
                    >
                      {s.icon}
                      <span className="hidden md:inline">{s.label}</span>
                    </button>
                  ))}
                </div>

                <input
                  type="time"
                  value={row.checkInTime}
                  onChange={(e) => updateRow(row.userId, 'checkInTime', e.target.value)}
                  className="w-28 text-xs bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
                />

                <input
                  type="text"
                  placeholder="Remark…"
                  value={row.remarks}
                  onChange={(e) => updateRow(row.userId, 'remarks', e.target.value)}
                  className="w-full sm:w-36 text-xs bg-gray-50 border border-gray-200 rounded-xl px-3 py-1.5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
                />
              </div>
            ))}
          </div>
        )}

        {rows.length > 0 && (
          <div className="flex items-center justify-between px-5 py-4 border-t border-gray-100 bg-gray-50/40">
            {error && <p className="text-xs text-red-500">{error}</p>}
            {success && (
              <p className="text-xs text-emerald-600 font-semibold">✓ Attendance saved!</p>
            )}
            {!error && !success && <span />}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition cursor-pointer shadow-sm"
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
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AttendancePage() {
  const [activeTab, setActiveTab] = useState<Tab>('students');
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    getAcademicYears(token)
      .then(({ academicYears }) => {
        setYears(academicYears);
        const paramYearId =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('yearId')
            : null;
        const matched = paramYearId
          ? academicYears.find((y) => y._id === paramYearId)
          : undefined;
        const current = matched ?? academicYears.find((y) => y.isCurrent) ?? academicYears[0];
        if (current) setSelectedYearId(current._id);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
<div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
              <CalendarCheck className="w-3.5 h-3.5" />
              Daily Roll Call
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Attendance</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Track daily attendance for students by class session and teaching staff.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {years.length > 0 && (
              <select
                value={selectedYearId}
                onChange={(e) => setSelectedYearId(e.target.value)}
                aria-label="Academic Year"
                className="px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-white/25 bg-white/15 backdrop-blur-md text-white focus:outline-none cursor-pointer [&>option]:text-gray-900"
              >
                {years.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name} {y.isCurrent ? '(Current)' : ''}
                  </option>
                ))}
              </select>
            )}

            <div className="flex gap-1 p-1 bg-white/15 backdrop-blur-md rounded-2xl border border-white/20">
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'students'
                    ? 'bg-white text-[var(--krakye-purple)] shadow-sm'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                Students
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('teachers')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'teachers'
                    ? 'bg-white text-[var(--krakye-purple)] shadow-sm'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                <Users className="w-4 h-4" />
                Teachers
              </button>
            </div>
          </div>
        </div>
      </div>

      {activeTab === 'students' ? (
        <StudentAttendanceTab academicYearId={selectedYearId} />
      ) : (
        <TeacherAttendanceTab />
      )}
    </div>
  );
}
