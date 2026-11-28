'use client';

import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Plus,
  Save,
  Settings,
  Trash2,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import {
  ApiClientError,
  deleteSubject,
  deleteSubjectAssignment,
  getAcademicYears,
  getAssessments,
  getClasses,
  getEnrollments,
  getMembers,
  getPerformanceAnalytics,
  getSubjectAssignments,
  getSubjects,
  getTerms,
  getTimetableSlots,
  updateSubject,
  upsertSubjectAssignment,
  type AcademicYear,
  type Assessment,
  type ClassSection,
  type Enrollment,
  type PerformanceAnalyticsResponse,
  type SchoolMember,
  type Subject,
  type SubjectAssignment,
  type Term,
  type TimetableSlot,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type SubjectTab = 'overview' | 'assignments' | 'assessments' | 'performance' | 'timetable' | 'settings';

function getRefId(val: string | { _id: string }): string {
  return typeof val === 'string' ? val : val._id;
}

export default function SubjectProfilePage() {
  const params = useParams<{ subjectId: string }>();
  const router = useRouter();
  const subjectId = params?.subjectId ?? '';

  const [tab, setTab] = useState<SubjectTab>('overview');
  const [subject, setSubject] = useState<Subject | null>(null);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [terms, setTerms] = useState<Term[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [assignments, setAssignments] = useState<SubjectAssignment[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [performance, setPerformance] = useState<PerformanceAnalyticsResponse | null>(null);
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add assignment form
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [assignClassId, setAssignClassId] = useState('');
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Settings form
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadInitial = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !subjectId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [subRes, yrRes, teachRes] = await Promise.all([
        getSubjects(token),
        getAcademicYears(token),
        getMembers(token, 'teacher'),
      ]);

      const found = subRes.subjects.find((s) => s._id === subjectId) ?? null;
      setSubject(found);
      if (found) {
        setEditName(found.name);
        setEditCode(found.code);
        setEditDescription(found.description ?? '');
      }

      setYears(yrRes.academicYears);
      setTeachers(teachRes.members);

      if (yrRes.academicYears.length > 0 && !selectedYearId) {
        const current =
          yrRes.academicYears.find((y) => y.isCurrent) ?? yrRes.academicYears[0];
        setSelectedYearId(current._id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load subject profile');
    } finally {
      setLoading(false);
    }
  }, [subjectId, selectedYearId]);

  const loadYearContext = useCallback(
    async (yearId: string) => {
      const token = getAccessToken();
      if (!token || !yearId || !subjectId) return;
      try {
        const [trmRes, clsRes, assignRes, enrollRes, assessRes] = await Promise.all([
          getTerms(token, yearId),
          getClasses(token, { academicYearId: yearId }),
          getSubjectAssignments(token, { academicYearId: yearId, subjectId }),
          getEnrollments(token, { academicYearId: yearId, status: 'enrolled' }),
          getAssessments(token, { subjectId }),
        ]);

        setTerms(trmRes.terms);
        setClasses(clsRes.classes);
        setAssignments(assignRes.assignments);
        setEnrollments(enrollRes.enrollments);
        const termIds = new Set(trmRes.terms.map((t) => t._id));
        setAssessments(assessRes.assessments.filter((a) => termIds.has(a.termId)));

        const [perfRes, ttRes] = await Promise.allSettled([
          getPerformanceAnalytics(token, { academicYearId: yearId, subjectId }),
          getTimetableSlots(token, { academicYearId: yearId, subjectId }),
        ]);
        if (perfRes.status === 'fulfilled') setPerformance(perfRes.value);
        if (ttRes.status === 'fulfilled') setTimetableSlots(ttRes.value.slots);
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Failed to load subject context');
      }
    },
    [subjectId],
  );

  useEffect(() => {
    void Promise.resolve().then(() => loadInitial());
  }, [loadInitial]);

  useEffect(() => {
    if (selectedYearId) {
      void Promise.resolve().then(() => loadYearContext(selectedYearId));
    }
  }, [selectedYearId, loadYearContext]);

  const classById = useMemo(() => new Map(classes.map((c) => [c._id, c])), [classes]);
  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.userId, t])), [teachers]);
  const termById = useMemo(() => new Map(terms.map((t) => [t._id, t])), [terms]);

  const distinctTeacherCount = useMemo(() => {
    const ids = new Set(assignments.map((a) => getRefId(a.teacherUserId)));
    return ids.size;
  }, [assignments]);

  const enrolledInSubjectCount = useMemo(() => {
    const assignedClassIds = new Set(assignments.map((a) => getRefId(a.classSectionId)));
    return enrollments.filter((e) => assignedClassIds.has(e.classSectionId)).length;
  }, [assignments, enrollments]);

  async function handleAddAssignment(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !subject || !assignClassId || !assignTeacherId) return;

    setAssigning(true);
    setError(null);
    setNotice(null);
    try {
      await upsertSubjectAssignment(token, {
        classSectionId: assignClassId,
        subjectId: subject._id,
        teacherUserId: assignTeacherId,
      });
      setAssignClassId('');
      setAssignTeacherId('');
      setShowAssignForm(false);
      await loadYearContext(selectedYearId);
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
      await loadYearContext(selectedYearId);
      setNotice('Teaching assignment removed.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to remove assignment');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !subject) return;
    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      const { subject: updated } = await updateSubject(token, subject._id, {
        name: editName.trim(),
        code: editCode.trim().toUpperCase(),
        description: editDescription.trim() || null,
      });
      setSubject(updated);
      setNotice('Subject details updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update subject');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleDeleteSubject() {
    const token = getAccessToken();
    if (!token || !subject) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteSubject(token, subject._id);
      router.push('/dashboard/academics-setup/subjects');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete subject');
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  if (loading && !subject) {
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

  if (!subject) {
    return (
      <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-8 text-center space-y-4">
        <p className="text-sm text-red-600">{error ?? 'Subject not found.'}</p>
        <Link
          href="/dashboard/academics-setup/subjects"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Subjects
        </Link>
      </div>
    );
  }

  const selectedYear = years.find((y) => y._id === selectedYearId);

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Year Switcher */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-[var(--krakye-muted)]">
          <Link
            href="/dashboard/academics-setup/subjects"
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--krakye-purple)] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Subjects
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--krakye-text)]">{subject.name}</span>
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
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-mono font-semibold text-white">
                {subject.code}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                {subject.isActive ? 'Active' : 'Inactive'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{subject.name}</h1>

            <p className="text-sm text-purple-100/90 max-w-2xl">
              {subject.description ||
                'Manage class offerings, teacher assignments, and assessments across the school.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setTab('settings')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold backdrop-blur-xs transition cursor-pointer w-fit"
          >
            <Settings className="w-4 h-4" />
            Subject Settings
          </button>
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
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Classes Offering</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {assignments.length}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {selectedYear?.name ?? 'Selected year'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Assigned Teachers</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {distinctTeacherCount}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">Teaching this subject</p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Students Studying It</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {enrolledInSubjectCount}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">Across assigned classes</p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Assessments</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {assessments.length}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {terms.length} term{terms.length === 1 ? '' : 's'} in year
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--krakye-border)] pb-3">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'assignments', label: `Classes & Teachers (${assignments.length})` },
            { id: 'assessments', label: `Assessments (${assessments.length})` },
            { id: 'performance', label: 'Performance' },
            { id: 'timetable', label: 'Timetable' },
            { id: 'settings', label: 'Settings' },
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
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">
                    Classes & Teachers
                  </p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {assignments.length} class assignment{assignments.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>

            <button
              type="button"
              onClick={() => setTab('assessments')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Assessments</p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {assessments.length} assessment{assessments.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>

            <Link
              href="/dashboard/exams"
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Exams & Results</p>
                  <p className="text-xs text-[var(--krakye-muted)]">Open gradebook & scores</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </Link>

            <button
              type="button"
              onClick={() => setTab('settings')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Subject Settings</p>
                  <p className="text-xs text-[var(--krakye-muted)]">Edit name, code & details</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                Teaching Assignments
              </h3>
              <button
                type="button"
                onClick={() => {
                  setTab('assignments');
                  setShowAssignForm(true);
                }}
                className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline cursor-pointer"
              >
                + Assign
              </button>
            </div>
            {assignments.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">
                No classes assigned for {selectedYear?.name ?? 'this year'} yet.
              </p>
            ) : (
              <div className="space-y-2">
                {assignments.slice(0, 6).map((a) => {
                  const clsId = getRefId(a.classSectionId);
                  const cls =
                    typeof a.classSectionId === 'object'
                      ? a.classSectionId
                      : classById.get(clsId);
                  const tId = getRefId(a.teacherUserId);
                  const t =
                    typeof a.teacherUserId === 'object'
                      ? a.teacherUserId
                      : teacherById.get(tId);
                  return (
                    <div
                      key={a._id}
                      className="rounded-xl bg-[var(--krakye-bg)]/60 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-[var(--krakye-text)]">
                        {cls?.name ?? clsId}
                      </span>
                      <span className="text-[var(--krakye-muted)]">
                        {t ? `${t.firstName} ${t.lastName}` : tId}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: CLASSES & TEACHERS */}
      {tab === 'assignments' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">
                Teaching Assignments · {selectedYear?.name ?? ''}
              </h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Every class offering {subject.name} and its assigned teacher.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAssignForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showAssignForm ? 'Close' : 'Add Teaching Assignment'}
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
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Teacher
                </label>
                <select
                  required
                  value={assignTeacherId}
                  onChange={(e) => setAssignTeacherId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Choose teacher...</option>
                  {teachers.map((t) => (
                    <option key={t.userId} value={t.userId}>
                      {t.firstName} {t.lastName}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={assigning || !assignClassId || !assignTeacherId}
                className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {assigning ? 'Saving...' : 'Save Assignment'}
              </button>
            </form>
          )}

          {assignments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No classes are offering {subject.name} in {selectedYear?.name ?? 'this year'} yet.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
              {assignments.map((a) => {
                const clsId = getRefId(a.classSectionId);
                const tId = getRefId(a.teacherUserId);
                const cls =
                  typeof a.classSectionId === 'object'
                    ? a.classSectionId
                    : classById.get(clsId);
                const t =
                  typeof a.teacherUserId === 'object' ? a.teacherUserId : teacherById.get(tId);
                const studentCount = enrollments.filter((e) => e.classSectionId === clsId).length;

                return (
                  <div
                    key={a._id}
                    className="p-4 flex items-center justify-between gap-4 hover:bg-[var(--krakye-bg)]/40 transition"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/academics-setup/classes/${clsId}`}
                        className="text-sm font-bold text-[var(--krakye-text)] hover:text-[var(--krakye-purple)] transition"
                      >
                        {cls?.name ?? clsId}
                      </Link>
                      <p className="text-xs text-[var(--krakye-muted)] mt-0.5">
                        Teacher: {t ? `${t.firstName} ${t.lastName}` : tId} ·{' '}
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" /> {studentCount} students
                        </span>
                      </p>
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
      )}

      {/* TAB: ASSESSMENTS */}
      {tab === 'assessments' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">
                Subject Assessments · {selectedYear?.name ?? ''}
              </h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Assessments across all classes offering {subject.name}.
              </p>
            </div>
            <Link
              href={`/dashboard/exams?yearId=${selectedYearId}&tab=assessments`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold"
            >
              <ClipboardCheck className="w-4 h-4" />
              Open Exams
            </Link>
          </div>

          {assessments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No assessments recorded for {subject.name} in {selectedYear?.name ?? 'this year'}{' '}
              yet.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
              {assessments.map((a) => {
                const cls = classById.get(a.classSectionId);
                const trm = termById.get(a.termId);
                return (
                  <div
                    key={a._id}
                    className="p-4 flex items-center justify-between gap-4 hover:bg-[var(--krakye-bg)]/40 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--krakye-text)] truncate">
                        {a.name}
                      </p>
                      <p className="text-xs text-[var(--krakye-muted)] truncate">
                        {cls?.name ?? a.classSectionId} · {trm?.name ?? a.termId} · Max:{' '}
                        {a.maxScore}
                      </p>
                    </div>
                    <Link
                      href={`/dashboard/exams?yearId=${selectedYearId}&termId=${a.termId}&classId=${a.classSectionId}&tab=results`}
                      className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline shrink-0"
                    >
                      View Scores
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: PERFORMANCE */}
      {tab === 'performance' && (
        <div className="space-y-4">
          {!performance || performance.overallAverage === null ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No graded assessment data for {subject.name} in {selectedYear?.name ?? 'this year'}{' '}
              yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
                <p className="text-xs font-semibold text-[var(--krakye-muted)]">
                  Overall Subject Average
                </p>
                <p className="text-3xl font-bold text-[var(--krakye-purple)]">
                  {performance.overallAverage}%
                </p>
                <p className="text-xs text-[var(--krakye-muted)]">
                  {performance.totalEntries} score entries
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2.5">
                <p className="text-sm font-bold text-[var(--krakye-text)]">
                  Performance by Class
                </p>
                {performance.byClass.map((c) => {
                  const cls = classById.get(c.id);
                  return (
                    <div key={c.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold">{cls?.name ?? c.id}</span>
                        <span>{c.average}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--krakye-purple)]"
                          style={{ width: `${c.average}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: TIMETABLE */}
      {tab === 'timetable' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--krakye-text)]">
              Scheduled Periods · {subject.name}
            </h2>
            <Link
              href="/dashboard/timetable"
              className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
            >
              Manage in Timetable
            </Link>
          </div>
          {timetableSlots.length === 0 ? (
            <p className="text-xs text-[var(--krakye-muted)]">No periods scheduled yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {timetableSlots.map((slot) => {
                const days = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
                const cls = classById.get(slot.classSectionId);
                const t = teacherById.get(slot.teacherUserId);
                return (
                  <div
                    key={slot._id}
                    className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5 text-xs space-y-1"
                  >
                    <p className="font-bold text-[var(--krakye-purple)]">
                      {days[slot.dayOfWeek]} · {slot.startTime}–{slot.endTime}
                    </p>
                    <p className="font-bold text-[var(--krakye-text)]">
                      {cls?.name ?? slot.classSectionId}
                    </p>
                    <p className="text-[var(--krakye-muted)]">
                      {t ? `${t.firstName} ${t.lastName}` : ''}
                      {slot.room ? ` · ${slot.room}` : ''}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: SETTINGS */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-2 rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-[var(--krakye-text)]">Subject Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Subject Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Subject Code
                </label>
                <input
                  type="text"
                  required
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingSettings ? 'Saving...' : 'Save Subject'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl bg-white border border-red-200 p-6 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-red-700">Danger Zone</h3>
            <p className="text-xs text-[var(--krakye-muted)]">
              Delete this subject if it has no linked assessments or assignments.
            </p>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full px-4 py-2.5 rounded-xl bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition cursor-pointer"
            >
              Delete Subject
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete Subject"
        description={`Are you sure you want to delete ${subject.name}? This cannot be undone.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
        busy={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDeleteSubject()}
      />
    </div>
  );
}
