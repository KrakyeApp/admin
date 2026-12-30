'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  Plus,
  Search,
  Save,
  Settings,
  UserMinus,
  Users,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { KpiCard } from '@/components/kpi-card';
import { Modal, ModalAction, ModalCancel } from '@/components/modal';
import { PickList } from '@/components/pick-list';
import {
  ApiClientError,
  deleteSubject,
  getAcademicYears,
  getAssessments,
  getClasses,
  getEnrollments,
  getMembers,
  getPerformanceAnalytics,
  getStudents,
  getSubjectAssignments,
  getSubjects,
  getTerms,
  getTimetableSlots,
  updateSubject,
  upsertSubjectAssignment,
  unassignSubjectTeacher,
  type AcademicYear,
  type Assessment,
  type ClassSection,
  type Enrollment,
  type PerformanceAnalyticsResponse,
  type SchoolMember,
  type Student,
  type Subject,
  type SubjectAssignment,
  type Term,
  type TimetableSlot,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { canOptimizeImage } from '@/lib/images';

type SubjectTab = 'overview' | 'assignments' | 'assessments' | 'performance' | 'timetable' | 'settings';

function getRefId(val: string | { _id: string } | null): string {
  return val ? (typeof val === 'string' ? val : val._id) : '';
}

function getAssessmentDisplayName(name: string): string {
  const displayName = name.replace(
    /^(?:TEST|QUIZ|ASSIGNMENT|MIDTERM|EXAM|FINAL\s+EXAM)\s+T\d+\s+[A-Z]+\d+\s+/i,
    '',
  ).trim();
  return displayName || name;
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
  const [students, setStudents] = useState<Student[]>([]);
  const [assignments, setAssignments] = useState<SubjectAssignment[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [performance, setPerformance] = useState<PerformanceAnalyticsResponse | null>(null);
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add assignment form
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [assignClassId, setAssignClassId] = useState('');
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [assessmentClassFilterId, setAssessmentClassFilterId] = useState('');
  const [assessmentSearch, setAssessmentSearch] = useState('');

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
      const [subRes, yrRes, teachRes, studentsRes] = await Promise.all([
        getSubjects(token),
        getAcademicYears(token),
        getMembers(token, 'teacher'),
        getStudents(token),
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
      setStudents(studentsRes.students);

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
  const studentById = useMemo(
    () => new Map(students.map((student) => [student._id, student])),
    [students],
  );
  const termById = useMemo(() => new Map(terms.map((t) => [t._id, t])), [terms]);
  const assignedClassIds = useMemo(
    () => new Set(assignments.map((a) => getRefId(a.classSectionId))),
    [assignments],
  );
  const subjectClasses = useMemo(
    () => classes.filter((classSection) => assignedClassIds.has(classSection._id)),
    [assignedClassIds, classes],
  );
  const enrolledCountByClass = useMemo(() => {
    const counts = new Map<string, number>();
    for (const enrollment of enrollments) {
      counts.set(
        enrollment.classSectionId,
        (counts.get(enrollment.classSectionId) ?? 0) + 1,
      );
    }
    return counts;
  }, [enrollments]);
  const studentsByClass = useMemo(() => {
    const studentsForClass = new Map<string, Student[]>();
    for (const enrollment of enrollments) {
      const student = studentById.get(enrollment.studentId);
      if (!student) continue;
      const classStudents = studentsForClass.get(enrollment.classSectionId) ?? [];
      classStudents.push(student);
      studentsForClass.set(enrollment.classSectionId, classStudents);
    }
    return studentsForClass;
  }, [enrollments, studentById]);
  const filteredAssessments = useMemo(() => {
    const query = assessmentSearch.trim().toLowerCase();
    return assessments.filter((assessment) => {
      if (assessmentClassFilterId && assessment.classSectionId !== assessmentClassFilterId) {
        return false;
      }

      if (!query) return true;

      const className =
        classById.get(assessment.classSectionId)?.name ?? assessment.classSectionId;
      const termName = termById.get(assessment.termId)?.name ?? assessment.termId;
      return `${assessment.name} ${assessment.type.replace(/_/g, ' ')} ${className} ${termName}`
        .toLowerCase()
        .includes(query);
    });
  }, [assessmentClassFilterId, assessmentSearch, assessments, classById, termById]);

  const distinctTeacherCount = useMemo(() => {
    const ids = new Set(assignments.map((a) => getRefId(a.teacherUserId)).filter(Boolean));
    return ids.size;
  }, [assignments]);

  const enrolledInSubjectCount = useMemo(() => {
    const assignedClassIds = new Set(assignments.map((a) => getRefId(a.classSectionId)));
    return enrollments.filter((e) => assignedClassIds.has(e.classSectionId)).length;
  }, [assignments, enrollments]);

  /** This year's classes where the subject has no teacher yet. */
  const classesWithoutTeacher = useMemo(() => {
    const taught = new Set(
      assignments
        .filter((a) => a.teacherUserId)
        .map((a) => (typeof a.classSectionId === 'string' ? a.classSectionId : a.classSectionId._id)),
    );
    return classes.filter((c) => !taught.has(c._id));
  }, [assignments, classes]);

  async function handleAddAssignment(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !subject || !assignClassId || !assignTeacherId) return;

    setAssigning(true);
    setError(null);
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
      toast.success('Teaching assignment saved.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save assignment');
    } finally {
      setAssigning(false);
    }
  }

  async function handleUnassignSubjectTeacher(assignmentId: string) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    try {
      await unassignSubjectTeacher(token, assignmentId);
      await loadYearContext(selectedYearId);
      toast.success('Teacher unassigned; the subject remains linked to the class.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to remove assignment');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !subject) return;
    setSavingSettings(true);
    setError(null);
    try {
      const { subject: updated } = await updateSubject(token, subject._id, {
        name: editName.trim(),
        code: editCode.trim().toUpperCase(),
        description: editDescription.trim() || null,
      });
      setSubject(updated);
      toast.success('Subject details updated.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update subject');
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
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete subject');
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
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-sm font-semibold"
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
            <StyledSelect
              value={selectedYearId}
              onChange={(e) => {
                setSelectedYearId(e.target.value);
                setAssessmentClassFilterId('');
              }}
              className="rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--krakye-text)]"
            >
              {years.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name} {y.isCurrent ? '(Current)' : ''}
                </option>
              ))}
            </StyledSelect>
          </div>
        )}
      </div>

      {/* Hero Banner */}
      <div className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white p-6 sm:p-8 shadow-sm">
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
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold backdrop-blur-xs transition cursor-pointer w-fit"
          >
            <Settings className="w-4 h-4" />
            Subject Settings
          </button>
        </div>

  <BrandBannerIllustration />
</div>

      {/* Alerts */}
      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          label="Classes offering"
          value={assignments.length}
          icon={<GraduationCap />}
          description={selectedYear?.name ?? 'Selected year'}
          className="min-w-0"
        />
        <KpiCard
          label="Assigned teachers"
          value={distinctTeacherCount}
          icon={<Users />}
          accent="blue"
          description="Teaching this subject"
          className="min-w-0"
        />
        <KpiCard
          label="Students studying it"
          value={enrolledInSubjectCount}
          icon={<UserMinus />}
          accent="green"
          description="Across assigned classes"
          className="min-w-0"
        />
        <KpiCard
          label="Assessments"
          value={assessments.length}
          icon={<ClipboardCheck />}
          accent="amber"
          description={`${terms.length} term${terms.length === 1 ? '' : 's'} in year`}
          className="min-w-0"
        />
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
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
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
              href="/dashboard/assessment"
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Assessments & Results</p>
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
                        {t ? `${t.firstName} ${t.lastName}` : 'Unassigned'}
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
                Every class offering {subject.name}, including those without a teacher assigned.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAssignClassId('');
                setAssignTeacherId('');
                setShowAssignForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Teaching Assignment
            </button>
          </div>

          <Modal
            open={showAssignForm}
            onClose={() => setShowAssignForm(false)}
            busy={assigning}
            onSubmit={handleAddAssignment}
            icon={BookOpen}
            size="lg"
            title={`Assign ${subject.name} to a class`}
            subtitle={`${selectedYear?.name ?? 'This year'} · classes where ${subject.name} has no teacher yet.`}
            footer={
              <>
                <ModalCancel onClick={() => setShowAssignForm(false)} disabled={assigning} />
                <ModalAction disabled={assigning || !assignClassId || !assignTeacherId}>
                  {assigning ? 'Saving...' : 'Assign'}
                </ModalAction>
              </>
            }
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--krakye-text)]">Class</p>
                <PickList
                  label="Classes"
                  items={classesWithoutTeacher.map((c) => ({
                    id: c._id,
                    title: c.name,
                    icon: <GraduationCap className="h-4 w-4" />,
                  }))}
                  selected={assignClassId ? [assignClassId] : []}
                  onChange={(ids) => setAssignClassId(ids[0] ?? '')}
                  searchPlaceholder="Search classes"
                  emptyText={classes.length ? `Every class already has a ${subject.name} teacher.` : 'There are no classes in this year yet.'}
                />
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--krakye-text)]">Teacher</p>
                <PickList
                  label="Teachers"
                  items={teachers.map((t) => ({
                    id: t.userId,
                    title: `${t.firstName} ${t.lastName}`,
                    subtitle: t.email ?? t.phone,
                    photoUrl: t.photoUrl,
                  }))}
                  selected={assignTeacherId ? [assignTeacherId] : []}
                  onChange={(ids) => setAssignTeacherId(ids[0] ?? '')}
                  searchPlaceholder="Search teachers"
                  emptyText="No teachers have been added yet."
                />
              </div>
            </div>
          </Modal>

          {assignments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No classes are offering {subject.name} in {selectedYear?.name ?? 'this year'} yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[var(--krakye-border)] bg-white">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-gray-50/90 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  <tr>
                    <th scope="col" className="px-4 py-3">#</th>
                    <th scope="col" className="px-4 py-3">Class</th>
                    <th scope="col" className="px-4 py-3">Teacher</th>
                    <th scope="col" className="px-4 py-3">Students</th>
                    <th scope="col" className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {assignments.map((assignment, index) => {
                    const classId = getRefId(assignment.classSectionId);
                    const teacherId = getRefId(assignment.teacherUserId);
                    const classSection =
                      typeof assignment.classSectionId === 'object'
                        ? assignment.classSectionId
                        : classById.get(classId);
                    const classHref = `/dashboard/academics-setup/classes/${classId}`;
                    const teacher =
                      typeof assignment.teacherUserId === 'object'
                        ? assignment.teacherUserId
                        : teacherById.get(teacherId);
                    const classStudents = studentsByClass.get(classId) ?? [];
                    const studentCount = enrolledCountByClass.get(classId) ?? 0;
                    const visibleStudents = classStudents.slice(0, 2);
                    const overflowCount = Math.max(0, studentCount - visibleStudents.length);

                    return (
                      <tr
                        key={assignment._id}
                        role="link"
                        tabIndex={0}
                        aria-label={`Open ${classSection?.name ?? classId} class`}
                        onClick={() => router.push(classHref)}
                        onKeyDown={(event) => {
                          if (event.target !== event.currentTarget || event.key !== 'Enter') return;
                          event.preventDefault();
                          router.push(classHref);
                        }}
                        className="group cursor-pointer transition-colors hover:bg-[var(--krakye-tint)]/35 focus-visible:outline-2 focus-visible:outline-[var(--krakye-purple)]"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-[var(--krakye-muted)]">
                          {index + 1}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-[var(--krakye-text)] transition group-hover:text-[var(--krakye-purple)]">
                            {classSection?.name ?? classId}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {teacher ? (
                            <p className="font-medium text-[var(--krakye-text)]">
                              {teacher.firstName} {teacher.lastName}
                            </p>
                          ) : (
                            <span className="text-[var(--krakye-muted)]">Unassigned</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            role="img"
                            aria-label={`${studentCount} students enrolled`}
                            className="inline-flex items-center"
                          >
                            {studentCount === 0 ? (
                              <span className="text-[var(--krakye-muted)]">—</span>
                            ) : visibleStudents.length === 0 ? (
                              <span className="text-sm font-semibold text-[var(--krakye-text)]">
                                {studentCount}
                              </span>
                            ) : (
                              <>
                                {visibleStudents.map((student) => (
                                  <span
                                    key={student._id}
                                    title={`${student.firstName} ${student.lastName}`}
                                    className="-ml-2 inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[var(--krakye-tint)] text-[10px] font-bold text-[var(--krakye-purple)] first:ml-0"
                                  >
                                    {student.photoUrl ? (
                                      <Image
                                        src={student.photoUrl}
                                        alt=""
                                        width={32}
                                        height={32}
                                        unoptimized={!canOptimizeImage(student.photoUrl)}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      `${student.firstName[0] ?? ''}${student.lastName[0] ?? ''}`.toUpperCase()
                                    )}
                                  </span>
                                ))}
                                {overflowCount > 0 ? (
                                  <span className="-ml-2 inline-flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-white bg-gray-100 px-1 text-[10px] font-semibold text-gray-600">
                                    +{overflowCount}
                                  </span>
                                ) : null}
                              </>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleUnassignSubjectTeacher(assignment._id);
                            }}
                            aria-label="Unassign teacher"
                            title="Unassign teacher"
                            className="inline-flex rounded-full p-2 text-[var(--krakye-muted)] transition hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <UserMinus className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
              href={`/dashboard/assessment?yearId=${selectedYearId}&tab=assessments`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold"
            >
              <ClipboardCheck className="w-4 h-4" />
              Open Assessments
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--krakye-muted)]" />
              <input
                type="search"
                value={assessmentSearch}
                onChange={(event) => setAssessmentSearch(event.target.value)}
                placeholder="Search assessments..."
                aria-label="Search assessments"
                className="w-full rounded-xl border border-[var(--krakye-border)] bg-white py-2 pl-9 pr-3 text-sm text-[var(--krakye-text)] outline-none focus:border-[var(--krakye-purple)]"
              />
            </div>
            <StyledSelect
              value={assessmentClassFilterId}
              onChange={(event) => setAssessmentClassFilterId(event.target.value)}
              aria-label="Filter assessments by class"
              className="w-full rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-2 text-sm"
            >
              <option value="">All classes</option>
              {subjectClasses.map((classSection) => (
                <option key={classSection._id} value={classSection._id}>
                  {classSection.name}
                </option>
              ))}
            </StyledSelect>
          </div>

          {assessments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No assessments recorded for {subject.name} in {selectedYear?.name ?? 'this year'}{' '}
              yet.
            </div>
          ) : filteredAssessments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No assessments match the selected class or search.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[var(--krakye-border)] bg-white">
              <table className="min-w-[760px] w-full text-left text-xs">
                <thead className="bg-gray-50/90 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  <tr>
                    <th scope="col" className="px-4 py-3">#</th>
                    <th scope="col" className="px-4 py-3">Name</th>
                    <th scope="col" className="px-4 py-3">Class</th>
                    <th scope="col" className="px-4 py-3">Term</th>
                    <th scope="col" className="px-4 py-3">Type</th>
                    <th scope="col" className="px-4 py-3">Date</th>
                    <th scope="col" className="px-4 py-3 text-right">Max score</th>
                    <th scope="col" className="px-4 py-3 text-right">Scores</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredAssessments.map((assessment, index) => {
                    const className =
                      classById.get(assessment.classSectionId)?.name ?? assessment.classSectionId;
                    const termName = termById.get(assessment.termId)?.name ?? assessment.termId;
                    const scoresHref = `/dashboard/assessment?yearId=${selectedYearId}&termId=${assessment.termId}&classId=${assessment.classSectionId}&tab=results`;

                    return (
                      <tr
                        key={assessment._id}
                        role="link"
                        tabIndex={0}
                        aria-label={`View scores for ${getAssessmentDisplayName(assessment.name)}`}
                        onClick={() => router.push(scoresHref)}
                        onKeyDown={(event) => {
                          if (event.target !== event.currentTarget || event.key !== 'Enter') return;
                          event.preventDefault();
                          router.push(scoresHref);
                        }}
                        className="cursor-pointer transition-colors hover:bg-[var(--krakye-tint)]/35 focus-visible:outline-2 focus-visible:outline-[var(--krakye-purple)]"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-[var(--krakye-muted)]">
                          {index + 1}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[var(--krakye-text)]">
                          {getAssessmentDisplayName(assessment.name)}
                        </td>
                        <td className="px-4 py-3 text-[var(--krakye-text)]">{className}</td>
                        <td className="px-4 py-3 text-[var(--krakye-text)]">{termName}</td>
                        <td className="whitespace-nowrap px-4 py-3 capitalize text-[var(--krakye-text)]">
                          {assessment.type.replace(/_/g, ' ')}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[var(--krakye-text)]">
                          {new Date(assessment.date).toLocaleDateString()}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-[var(--krakye-text)]">
                          {assessment.maxScore}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <span className="font-semibold text-[var(--krakye-purple)]">
                            View scores
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
                const teacherId = typeof slot.teacherUserId === 'string'
                  ? slot.teacherUserId
                  : slot.teacherUserId?._id;
                const t = teacherId ? teacherById.get(teacherId) : undefined;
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
                      {t ? `${t.firstName} ${t.lastName}` : 'No Teacher Assigned'}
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
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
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
              className="w-full px-4 py-2.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition cursor-pointer"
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
