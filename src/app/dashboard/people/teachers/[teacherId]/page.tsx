'use client';

import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  GraduationCap,
  Mail,
  Pencil,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  deleteSubjectAssignment,
  getAcademicYears,
  getClasses,
  getClubs,
  getDocuments,
  getHostels,
  getLeaveRequests,
  getMembers,
  getStaffRecords,
  getSubjectAssignments,
  getSubjects,
  getTimetableSlots,
  updateMember,
  upsertSubjectAssignment,
  type AcademicYear,
  type ClassSection,
  type Club,
  type DocumentRecord,
  type Hostel,
  type LeaveRequest,
  type SchoolMember,
  type StaffRecord,
  type Subject,
  type SubjectAssignment,
  type TimetableSlot,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type TeacherTab = 'overview' | 'personal' | 'assignments' | 'duties' | 'history' | 'account';

function getRefId(val: string | { _id: string }): string {
  return typeof val === 'string' ? val : val._id;
}

export default function TeacherProfilePage() {
  const params = useParams<{ teacherId: string }>();
  const teacherUserId = params?.teacherId ?? '';

  const [tab, setTab] = useState<TeacherTab>('overview');
  const [teacher, setTeacher] = useState<SchoolMember | null>(null);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [allClasses, setAllClasses] = useState<ClassSection[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [allAssignments, setAllAssignments] = useState<SubjectAssignment[]>([]);
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>([]);
  const [patronClubs, setPatronClubs] = useState<Club[]>([]);
  const [supervisedHostels, setSupervisedHostels] = useState<Hostel[]>([]);
  const [hrRecord, setHrRecord] = useState<StaffRecord | null>(null);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [teacherDocs, setTeacherDocs] = useState<DocumentRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Edit Personal Details
  const [editingInfo, setEditingInfo] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  // Assign Class & Subject form
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [assignClassId, setAssignClassId] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Account status toggle
  const [togglingAccount, setTogglingAccount] = useState(false);

  const loadProfile = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !teacherUserId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [membersRes, yearsRes, classesRes, subjectsRes, assignRes] = await Promise.all([
        getMembers(token, 'teacher'),
        getAcademicYears(token),
        getClasses(token),
        getSubjects(token),
        getSubjectAssignments(token, { teacherUserId }),
      ]);

      const found =
        membersRes.members.find((m) => m.userId === teacherUserId) ?? null;
      setTeacher(found);
      if (found) {
        setFirstName(found.firstName);
        setLastName(found.lastName);
        setPhone(found.phone ?? '');
      }

      setYears(yearsRes.academicYears);
      setAllClasses(classesRes.classes);
      setSubjects(subjectsRes.subjects);
      setAllAssignments(assignRes.assignments);

      const [ttRes, clbRes, hstRes, hrRes, lvRes, docRes] = await Promise.allSettled([
        getTimetableSlots(token, { teacherUserId }),
        getClubs(token, teacherUserId),
        getHostels(token, teacherUserId),
        getStaffRecords(token, teacherUserId),
        getLeaveRequests(token, { teacherUserId }),
        getDocuments(token, { ownerType: 'teacher', ownerId: teacherUserId }),
      ]);
      if (ttRes.status === 'fulfilled') setTimetableSlots(ttRes.value.slots);
      if (clbRes.status === 'fulfilled') setPatronClubs(clbRes.value.clubs);
      if (hstRes.status === 'fulfilled') setSupervisedHostels(hstRes.value.hostels);
      if (hrRes.status === 'fulfilled') setHrRecord(hrRes.value.records[0] ?? null);
      if (lvRes.status === 'fulfilled') setLeaveRequests(lvRes.value.leaves);
      if (docRes.status === 'fulfilled') setTeacherDocs(docRes.value.documents);

      if (yearsRes.academicYears.length > 0 && !selectedYearId) {
        const current =
          yearsRes.academicYears.find((y) => y.isCurrent) ?? yearsRes.academicYears[0];
        setSelectedYearId(current._id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load teacher profile');
    } finally {
      setLoading(false);
    }
  }, [teacherUserId, selectedYearId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadProfile());
  }, [loadProfile]);

  const classById = useMemo(() => new Map(allClasses.map((c) => [c._id, c])), [allClasses]);
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s._id, s])), [subjects]);

  const yearClasses = useMemo(
    () => allClasses.filter((c) => c.academicYearId === selectedYearId),
    [allClasses, selectedYearId],
  );

  const homeroomClassesForYear = useMemo(
    () => yearClasses.filter((c) => c.homeroomTeacherId === teacherUserId),
    [yearClasses, teacherUserId],
  );

  const assignmentsForYear = useMemo(
    () => allAssignments.filter((a) => a.academicYearId === selectedYearId),
    [allAssignments, selectedYearId],
  );

  const distinctSubjectsCount = useMemo(() => {
    return new Set(assignmentsForYear.map((a) => getRefId(a.subjectId))).size;
  }, [assignmentsForYear]);

  const sortedYears = useMemo(
    () => [...years].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [years],
  );

  async function handleSaveInfo(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !teacher) return;
    setSavingInfo(true);
    setError(null);
    setNotice(null);
    try {
      const { member } = await updateMember(token, teacher.membershipId, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim() || null,
      });
      setTeacher(member);
      setEditingInfo(false);
      setNotice('Teacher details updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update teacher');
    } finally {
      setSavingInfo(false);
    }
  }

  async function handleAddAssignment(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !assignClassId || !assignSubjectId) return;
    setAssigning(true);
    setError(null);
    setNotice(null);
    try {
      await upsertSubjectAssignment(token, {
        classSectionId: assignClassId,
        subjectId: assignSubjectId,
        teacherUserId,
      });
      setAssignClassId('');
      setAssignSubjectId('');
      setShowAssignForm(false);
      await loadProfile();
      setNotice('Teaching assignment saved.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save assignment');
    } finally {
      setAssigning(false);
    }
  }

  async function handleRemoveAssignment(assignmentId: string) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setNotice(null);
    try {
      await deleteSubjectAssignment(token, assignmentId);
      await loadProfile();
      setNotice('Teaching assignment removed.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to remove assignment');
    }
  }

  async function handleToggleAccount() {
    const token = getAccessToken();
    if (!token || !teacher) return;
    setTogglingAccount(true);
    setError(null);
    setNotice(null);
    const nextStatus = teacher.status === 'suspended' ? 'active' : 'suspended';
    try {
      const { member } = await updateMember(token, teacher.membershipId, {
        status: nextStatus,
      });
      setTeacher(member);
      setNotice(
        nextStatus === 'active' ? 'Teacher account activated.' : 'Teacher account deactivated.',
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update account status');
    } finally {
      setTogglingAccount(false);
    }
  }

  if (loading && !teacher) {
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

  if (!teacher) {
    return (
      <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-8 text-center space-y-4">
        <p className="text-sm text-red-600">{error ?? 'Teacher not found.'}</p>
        <Link
          href="/dashboard/people/teachers"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Teachers
        </Link>
      </div>
    );
  }

  const fullName = `${teacher.firstName} ${teacher.lastName}`;
  const initials = `${teacher.firstName[0] ?? ''}${teacher.lastName[0] ?? ''}`.toUpperCase();
  const isSuspended = teacher.status === 'suspended';
  const selectedYear = years.find((y) => y._id === selectedYearId);

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Academic Year Switcher */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-[var(--krakye-muted)]">
          <Link
            href="/dashboard/people/teachers"
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--krakye-purple)] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Teachers
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--krakye-text)]">{fullName}</span>
        </div>

        {years.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--krakye-muted)]">Academic year:</span>
            <select
              value={selectedYearId}
              onChange={(e) => setSelectedYearId(e.target.value)}
              className="rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--krakye-text)]"
            >
              {years.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name} {y.isCurrent ? '(Current)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white p-6 sm:p-8 shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {teacher.photoUrl ? (
              <img
                src={teacher.photoUrl}
                alt={fullName}
                className="w-20 h-20 rounded-full object-cover ring-4 ring-white/20 shrink-0"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-white/15 backdrop-blur-xs text-white text-2xl font-bold flex items-center justify-center ring-4 ring-white/20 shrink-0">
                {initials}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-semibold text-white">
                  Teaching Staff
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    isSuspended
                      ? 'bg-slate-200 text-slate-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {isSuspended ? 'Deactivated' : 'Active'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{fullName}</h1>

              <div className="flex items-center gap-4 flex-wrap text-xs text-purple-100/90">
                {teacher.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-purple-200" />
                    {teacher.email}
                  </span>
                )}
                {teacher.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-purple-200" />
                    {teacher.phone}
                  </span>
                )}
              </div>
            </div>
          </div>

          {homeroomClassesForYear.length > 0 && (
            <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-4 border border-white/15 min-w-[200px]">
              <p className="text-[11px] uppercase tracking-wider text-purple-200 font-semibold">
                Class Teacher ({selectedYear?.name})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {homeroomClassesForYear.map((c) => (
                  <Link
                    key={c._id}
                    href={`/dashboard/academics-setup/classes/${c._id}`}
                    className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition"
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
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

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Homeroom Classes</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {homeroomClassesForYear.length}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {selectedYear?.name ?? 'Selected year'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Subject Assignments</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {assignmentsForYear.length}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">Class-subject pairs</p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Subjects Taught</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {distinctSubjectsCount}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">Distinct subjects</p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Account Status</p>
          <p className="text-xl font-bold text-[var(--krakye-text)] mt-1">
            {isSuspended ? 'Deactivated' : 'Active'}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">System login access</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--krakye-border)] pb-3">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'personal', label: 'Personal Details' },
            { id: 'assignments', label: `Classes & Subjects (${assignmentsForYear.length})` },
            { id: 'duties', label: 'Timetable & Duties' },
            { id: 'history', label: 'History' },
            { id: 'account', label: 'Account' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setNotice(null);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              tab === item.id
                ? 'bg-[var(--krakye-purple)] text-white shadow-xs'
                : 'bg-white text-[var(--krakye-muted)] border border-[var(--krakye-border)] hover:text-[var(--krakye-text)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5 h-fit">
            <button
              type="button"
              onClick={() => setTab('assignments')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-[var(--krakye-purple)] flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">
                    Classes & Subjects
                  </p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {assignmentsForYear.length} assignment
                    {assignmentsForYear.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>

            <button
              type="button"
              onClick={() => setTab('history')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">
                    Teaching History
                  </p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    Across {years.length} academic year{years.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>

            <Link
              href="/dashboard/attendance?tab=teachers"
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Staff Attendance</p>
                  <p className="text-xs text-[var(--krakye-muted)]">View daily check-in logs</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </Link>

            <button
              type="button"
              onClick={() => setTab('account')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Account Access</p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {isSuspended ? 'Deactivated' : 'Active'} login status
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-[var(--krakye-text)]">
              Current Teaching Load ({selectedYear?.name})
            </h3>
            {assignmentsForYear.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">
                No subject assignments for this year yet.
              </p>
            ) : (
              <div className="space-y-2">
                {assignmentsForYear.slice(0, 6).map((a) => {
                  const clsId = getRefId(a.classSectionId);
                  const subId = getRefId(a.subjectId);
                  const cls =
                    typeof a.classSectionId === 'object'
                      ? a.classSectionId
                      : classById.get(clsId);
                  const sub =
                    typeof a.subjectId === 'object' ? a.subjectId : subjectById.get(subId);
                  return (
                    <div
                      key={a._id}
                      className="rounded-xl bg-[var(--krakye-bg)]/60 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-[var(--krakye-text)]">
                        {cls?.name ?? clsId}
                      </span>
                      <span className="text-[var(--krakye-muted)]">
                        {sub?.name ?? subId}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: PERSONAL DETAILS */}
      {tab === 'personal' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">Personal Details</h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Permanent staff contact and identity details.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingInfo((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              {editingInfo ? 'Cancel' : 'Edit Details'}
            </button>
          </div>

          {editingInfo ? (
            <form onSubmit={handleSaveInfo} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  First Name
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Last Name
                </label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingInfo}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingInfo ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
                <p className="text-[11px] text-[var(--krakye-muted)]">Full Name</p>
                <p className="font-semibold text-[var(--krakye-text)] mt-0.5">{fullName}</p>
              </div>
              <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
                <p className="text-[11px] text-[var(--krakye-muted)]">Email</p>
                <p className="font-semibold text-[var(--krakye-text)] mt-0.5">
                  {teacher.email ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
                <p className="text-[11px] text-[var(--krakye-muted)]">Phone</p>
                <p className="font-semibold text-[var(--krakye-text)] mt-0.5">
                  {teacher.phone ?? '—'}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: CLASSES & SUBJECTS */}
      {tab === 'assignments' && (
        <div className="space-y-6">
          {/* Homeroom Responsibility */}
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[var(--krakye-text)]">
              Class Teacher (Homeroom) · {selectedYear?.name}
            </h3>
            {homeroomClassesForYear.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">
                Not assigned as homeroom teacher for any class in {selectedYear?.name}.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {homeroomClassesForYear.map((c) => (
                  <Link
                    key={c._id}
                    href={`/dashboard/academics-setup/classes/${c._id}`}
                    className="px-3.5 py-2 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-semibold hover:opacity-90"
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Subject Teaching Assignments */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Subject Teaching Assignments · {selectedYear?.name}
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Classes and subjects taught by {fullName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssignForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {showAssignForm ? 'Close' : 'Assign Class & Subject'}
              </button>
            </div>

            {showAssignForm && (
              <form
                onSubmit={handleAddAssignment}
                className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Class
                  </label>
                  <select
                    required
                    value={assignClassId}
                    onChange={(e) => setAssignClassId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Choose class...</option>
                    {yearClasses.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Subject
                  </label>
                  <select
                    required
                    value={assignSubjectId}
                    onChange={(e) => setAssignSubjectId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Choose subject...</option>
                    {subjects.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={assigning || !assignClassId || !assignSubjectId}
                  className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {assigning ? 'Saving...' : 'Save Assignment'}
                </button>
              </form>
            )}

            {assignmentsForYear.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
                No subject assignments for {selectedYear?.name ?? 'this year'} yet.
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
                {assignmentsForYear.map((a) => {
                  const clsId = getRefId(a.classSectionId);
                  const subId = getRefId(a.subjectId);
                  const cls =
                    typeof a.classSectionId === 'object'
                      ? a.classSectionId
                      : classById.get(clsId);
                  const sub =
                    typeof a.subjectId === 'object' ? a.subjectId : subjectById.get(subId);
                  return (
                    <div
                      key={a._id}
                      className="p-4 flex items-center justify-between gap-4 hover:bg-[var(--krakye-bg)]/40 transition"
                    >
                      <div className="flex items-center gap-3 flex-wrap min-w-0">
                        <Link
                          href={`/dashboard/academics-setup/classes/${clsId}`}
                          className="text-sm font-bold text-[var(--krakye-text)] hover:text-[var(--krakye-purple)]"
                        >
                          {cls?.name ?? clsId}
                        </Link>
                        <span className="text-xs text-[var(--krakye-muted)]">·</span>
                        <Link
                          href={`/dashboard/academics-setup/subjects/${subId}`}
                          className="text-sm font-semibold text-[var(--krakye-purple)] hover:underline"
                        >
                          {sub ? `${sub.name} (${sub.code})` : subId}
                        </Link>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveAssignment(a._id)}
                        aria-label="Remove assignment"
                        className="p-2 rounded-xl text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: TIMETABLE & DUTIES */}
      {tab === 'duties' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--krakye-text)] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--krakye-purple)]" />
                Weekly Timetable
              </h3>
              <Link
                href="/dashboard/timetable"
                className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
              >
                Open Timetable
              </Link>
            </div>
            {timetableSlots.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">No timetable periods scheduled.</p>
            ) : (
              <div className="space-y-2">
                {timetableSlots.map((slot) => {
                  const days = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
                  const cls = classById.get(slot.classSectionId);
                  const sub = subjectById.get(slot.subjectId);
                  return (
                    <div
                      key={slot._id}
                      className="rounded-xl bg-[var(--krakye-bg)]/60 px-3.5 py-2.5 text-xs flex items-center justify-between"
                    >
                      <div>
                        <span className="font-bold text-[var(--krakye-purple)] mr-2">
                          {days[slot.dayOfWeek]} {slot.startTime}–{slot.endTime}
                        </span>
                        <span className="font-semibold text-[var(--krakye-text)]">
                          {sub?.name ?? slot.subjectId}
                        </span>
                      </div>
                      <span className="text-[var(--krakye-muted)]">
                        {cls?.name ?? slot.classSectionId}
                        {slot.room ? ` · ${slot.room}` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
              <h3 className="text-sm font-bold text-[var(--krakye-text)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--krakye-purple)]" />
                Club Patron
              </h3>
              {patronClubs.length === 0 ? (
                <p className="text-xs text-[var(--krakye-muted)]">No clubs assigned.</p>
              ) : (
                patronClubs.map((c) => (
                  <p key={c._id} className="text-xs font-semibold text-[var(--krakye-text)]">
                    {c.name}
                  </p>
                ))
              )}
            </div>

            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
              <h3 className="text-sm font-bold text-[var(--krakye-text)] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[var(--krakye-purple)]" />
                Housemaster
              </h3>
              {supervisedHostels.length === 0 ? (
                <p className="text-xs text-[var(--krakye-muted)]">No hostels assigned.</p>
              ) : (
                supervisedHostels.map((h) => (
                  <p key={h._id} className="text-xs font-semibold text-[var(--krakye-text)]">
                    {h.name}
                  </p>
                ))
              )}
            </div>

            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--krakye-text)]">HR &amp; Leaves</h3>
                <Link
                  href="/dashboard/hr"
                  className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
                >
                  Manage
                </Link>
              </div>
              {hrRecord ? (
                <p className="text-xs text-[var(--krakye-muted)]">
                  {hrRecord.designation ?? 'Staff'} · {hrRecord.department ?? 'General'} (
                  {hrRecord.employmentType})
                </p>
              ) : (
                <p className="text-xs text-[var(--krakye-muted)]">No HR record yet.</p>
              )}
              <p className="text-xs text-[var(--krakye-muted)]">
                {leaveRequests.length} leave request{leaveRequests.length === 1 ? '' : 's'} ·{' '}
                {teacherDocs.length} document{teacherDocs.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB: HISTORY */}
      {tab === 'history' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[var(--krakye-text)]">Teaching History</h2>
            <p className="text-xs text-[var(--krakye-muted)]">
              Homeroom and subject responsibilities across academic years.
            </p>
          </div>

          <div className="space-y-3">
            {sortedYears.map((yr) => {
              const yrHomerooms = allClasses.filter(
                (c) => c.academicYearId === yr._id && c.homeroomTeacherId === teacherUserId,
              );
              const yrAssigns = allAssignments.filter((a) => a.academicYearId === yr._id);
              return (
                <div
                  key={yr._id}
                  className="rounded-2xl border border-[var(--krakye-border)] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[var(--krakye-text)]">
                      {yr.name}
                    </span>
                    {yr.isCurrent && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                        Current
                      </span>
                    )}
                  </div>
                  {yrHomerooms.length === 0 && yrAssigns.length === 0 ? (
                    <p className="text-xs text-[var(--krakye-muted)]">
                      No recorded assignments in {yr.name}.
                    </p>
                  ) : (
                    <div className="text-xs text-[var(--krakye-muted)] space-y-1">
                      {yrHomerooms.length > 0 && (
                        <p>
                          <span className="font-semibold text-[var(--krakye-text)]">
                            Class Teacher:
                          </span>{' '}
                          {yrHomerooms.map((c) => c.name).join(', ')}
                        </p>
                      )}
                      {yrAssigns.length > 0 && (
                        <p>
                          <span className="font-semibold text-[var(--krakye-text)]">
                            Subjects:
                          </span>{' '}
                          {yrAssigns
                            .map((a) => {
                              const cls =
                                typeof a.classSectionId === 'object'
                                  ? a.classSectionId
                                  : classById.get(getRefId(a.classSectionId));
                              const sub =
                                typeof a.subjectId === 'object'
                                  ? a.subjectId
                                  : subjectById.get(getRefId(a.subjectId));
                              return `${sub?.name ?? 'Subject'} (${cls?.name ?? 'Class'})`;
                            })
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: ACCOUNT */}
      {tab === 'account' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--krakye-text)]">
              System Account Access
            </h2>
            <p className="text-xs text-[var(--krakye-muted)]">
              Control whether {fullName} can sign in to the Krakye platform.
            </p>
          </div>
          <button
            type="button"
            disabled={togglingAccount}
            onClick={() => void handleToggleAccount()}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
              isSuspended
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            {isSuspended ? (
              <>
                <UserCheck className="w-4 h-4" />
                Activate Account
              </>
            ) : (
              <>
                <UserX className="w-4 h-4" />
                Deactivate Account
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
