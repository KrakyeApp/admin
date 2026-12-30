'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock,
  GraduationCap,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Save,
  Search,
  Settings,
  TrendingUp,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ClassAttendanceWorkspace } from '@/components/attendance/attendance-panels';
import { ClassAssessmentsPanel } from '@/components/class-assessments/class-assessments-panel';
import { ConfirmModal } from '@/components/confirm-modal';
import { KpiCard } from '@/components/kpi-card';
import { Modal, ModalAction, ModalCancel } from '@/components/modal';
import { PickList } from '@/components/pick-list';
import {
  ApiClientError,
  createEnrollment,
  deleteClassSection,
  getAssessments,
  getClassOverview,
  getEnrollments,
  getGradeLevels,
  getMembers,
  getPerformanceAnalytics,
  getStudents,
  getSubjectAssignments,
  getSubjects,
  getTimetableSlots,
  updateClassSection,
  updateEnrollment,
  upsertSubjectAssignment,
  unassignSubjectTeacher,
  type Assessment,
  type ClassOverviewResponse,
  type Enrollment,
  type GradeLevel,
  type PerformanceAnalyticsResponse,
  type SchoolMember,
  type Student,
  type Subject,
  type SubjectAssignment,
  type TimetableSlot,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { canOptimizeImage } from '@/lib/images';
import { useAdmissionsStatus } from '@/lib/use-admissions-status';
import { PromotionModal } from '@/components/admissions/promotion-modal';

function getRefId(val: string | { _id: string } | null): string {
  return val ? (typeof val === 'string' ? val : val._id) : '';
}

type ClassTab =
  | 'overview'
  | 'students'
  | 'teachers'
  | 'subjects'
  | 'attendance'
  | 'assessments'
  | 'performance'
  | 'timetable'
  | 'settings';

export default function ClassWorkspacePage() {
  const params = useParams<{ classId: string }>();
  const router = useRouter();
  const classId = params?.classId ?? '';

  const [tab, setTab] = useState<ClassTab>('overview');
  const [selectedTermId, setSelectedTermId] = useState<string>('');
  const [overview, setOverview] = useState<ClassOverviewResponse | null>(null);
  const admissions = useAdmissionsStatus(overview?.academicYear._id);
  const [promotionOpen, setPromotionOpen] = useState(false);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [assignments, setAssignments] = useState<SubjectAssignment[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [performance, setPerformance] = useState<PerformanceAnalyticsResponse | null>(null);
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Students tab state
  const [studentSearch, setStudentSearch] = useState('');
  const [studentViewMode, setStudentViewMode] = useState<'grid' | 'list'>('list');
  const [showEnrollForm, setShowEnrollForm] = useState(false);
  const [enrollStudentId, setEnrollStudentId] = useState('');
  const [enrollSearch, setEnrollSearch] = useState('');
  const [enrolling, setEnrolling] = useState(false);

  // Subjects tab state
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);
  const [editAssignmentTeacherId, setEditAssignmentTeacherId] = useState('');
  const [savingAssignment, setSavingAssignment] = useState(false);

  // Settings tab state
  const [editName, setEditName] = useState('');
  const [editSection, setEditSection] = useState('');
  const [editGradeId, setEditGradeId] = useState('');
  const [editCapacity, setEditCapacity] = useState('');
  const [editHomeroomId, setEditHomeroomId] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [withdrawTarget, setWithdrawTarget] = useState<{ enrollmentId: string; name: string } | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [reenrollingId, setReenrollingId] = useState<string | null>(null);
  const [deletingClass, setDeletingClass] = useState(false);

  const loadWorkspace = useCallback(
    async (termOverride?: string) => {
      const token = getAccessToken();
      if (!token || !classId) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const termQuery = termOverride !== undefined ? termOverride : selectedTermId || undefined;
        const ov = await getClassOverview(token, classId, termQuery);
        setOverview(ov);
        if (!selectedTermId && ov.selectedTerm?._id) {
          setSelectedTermId(ov.selectedTerm._id);
        }

        const effectiveTermId = termQuery || ov.selectedTerm?._id;
        const [
          gradesRes,
          teachersRes,
          subjectsRes,
          studentsRes,
          enrollRes,
          assignRes,
          assessRes,
        ] = await Promise.all([
          getGradeLevels(token),
          getMembers(token, 'teacher'),
          getSubjects(token),
          getStudents(token),
          getEnrollments(token, {
            academicYearId: ov.academicYear._id,
            classSectionId: classId,
          }),
          getSubjectAssignments(token, {
            academicYearId: ov.academicYear._id,
            classSectionId: classId,
          }),
          effectiveTermId
            ? getAssessments(token, { termId: effectiveTermId, classSectionId: classId })
            : Promise.resolve({ assessments: [] }),
        ]);

        setGrades(gradesRes.gradeLevels);
        setTeachers(teachersRes.members);
        setSubjects(subjectsRes.subjects);
        setStudents(studentsRes.students);
        setEnrollments(enrollRes.enrollments);
        setAssignments(assignRes.assignments);
        setAssessments(assessRes.assessments);

        const [perfRes, ttRes] = await Promise.allSettled([
          getPerformanceAnalytics(token, {
            classSectionId: classId,
            ...(effectiveTermId ? { termId: effectiveTermId } : {}),
          }),
          getTimetableSlots(token, {
            academicYearId: ov.academicYear._id,
            classSectionId: classId,
          }),
        ]);
        if (perfRes.status === 'fulfilled') setPerformance(perfRes.value);
        if (ttRes.status === 'fulfilled') setTimetableSlots(ttRes.value.slots);

        // Sync settings form
        setEditName(ov.classSection.name);
        setEditSection(ov.classSection.section);
        setEditGradeId(ov.classSection.gradeLevelId);
        setEditCapacity(
          ov.classSection.capacity !== undefined ? String(ov.classSection.capacity) : '',
        );
        setEditHomeroomId(ov.classSection.homeroomTeacherId ?? '');
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Failed to load class workspace');
      } finally {
        setLoading(false);
      }
    },
    [classId, selectedTermId],
  );

  useEffect(() => {
    void Promise.resolve().then(() => loadWorkspace());
  }, [loadWorkspace]);

  const studentById = useMemo(() => new Map(students.map((s) => [s._id, s])), [students]);
  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.userId, t])), [teachers]);
  const subjectById = useMemo(() => new Map(subjects.map((s) => [s._id, s])), [subjects]);
  /** Active subjects with no teacher in this class yet: never offered, or left without a teacher. */
  const availableSubjects = useMemo(() => {
    const taughtSubjectIds = new Set(
      assignments.filter((assignment) => assignment.teacherUserId).map((assignment) => getRefId(assignment.subjectId)),
    );
    return subjects
      .filter((subject) => subject.isActive && !taughtSubjectIds.has(subject._id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [assignments, subjects]);

  // Withdrawn, transferred and graduated students keep their enrollment (and its history) but
  // are no longer in the class: they are listed apart, and can be enrolled again.
  const currentEnrollments = useMemo(
    () => enrollments.filter((e) => e.status === 'enrolled' || e.status === 'pending'),
    [enrollments],
  );
  const formerEnrollments = useMemo(
    () => enrollments.filter((e) => e.status !== 'enrolled' && e.status !== 'pending'),
    [enrollments],
  );

  const enrolledStudentIds = useMemo(
    () => new Set(currentEnrollments.map((e) => e.studentId)),
    [currentEnrollments],
  );

  const availableStudents = useMemo(
    () => students.filter((s) => !enrolledStudentIds.has(s._id)),
    [students, enrolledStudentIds],
  );

  const formerStudentIds = useMemo(
    () => new Set(formerEnrollments.map((e) => e.studentId)),
    [formerEnrollments],
  );

  const enrollCandidates = useMemo(() => {
    const q = enrollSearch.trim().toLowerCase();
    return availableStudents
      .filter((s) => !q || `${s.firstName} ${s.middleName ?? ''} ${s.lastName} ${s.studentNumber ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  }, [availableStudents, enrollSearch]);

  const filteredEnrollments = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return currentEnrollments.filter((enr) => {
      if (!q) return true;
      const st = studentById.get(enr.studentId);
      if (!st) return false;
      const full = `${st.firstName} ${st.lastName} ${st.studentNumber ?? ''}`.toLowerCase();
      return full.includes(q);
    });
  }, [currentEnrollments, studentById, studentSearch]);

  const classTeacher = overview?.classSection.homeroomTeacherId
    ? teacherById.get(overview.classSection.homeroomTeacherId)
    : undefined;

  const teacherAssignmentsGrouped = useMemo(() => {
    const map = new Map<string, SubjectAssignment[]>();
    for (const a of assignments) {
      if (!a.teacherUserId) continue;
      const tId = getRefId(a.teacherUserId);
      const list = map.get(tId) ?? [];
      list.push(a);
      map.set(tId, list);
    }
    return map;
  }, [assignments]);

  async function handleTermSwitch(nextTermId: string) {
    setSelectedTermId(nextTermId);
    await loadWorkspace(nextTermId);
  }

  async function handleEnrollStudent(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !overview || !enrollStudentId) return;
    setEnrolling(true);
    setError(null);
    try {
      await createEnrollment(token, {
        studentId: enrollStudentId,
        academicYearId: overview.academicYear._id,
        classSectionId: overview.classSection._id,
        status: 'enrolled',
      });
      setEnrollStudentId('');
      setEnrollSearch('');
      setShowEnrollForm(false);
      await loadWorkspace();
      toast.success('Student added to class.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to enroll student');
    } finally {
      setEnrolling(false);
    }
  }

  async function handleReenroll(enrollmentId: string) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setReenrollingId(enrollmentId);
    try {
      await updateEnrollment(token, enrollmentId, { status: 'enrolled' });
      await loadWorkspace();
      toast.success('Student enrolled in this class again.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to enroll the student again');
    } finally {
      setReenrollingId(null);
    }
  }

  async function handleRemoveEnrollment(enrollmentId: string) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setWithdrawing(true);
    try {
      await updateEnrollment(token, enrollmentId, { status: 'withdrawn' });
      await loadWorkspace();
      toast.success('Student enrollment marked as withdrawn.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update enrollment');
    } finally {
      setWithdrawing(false);
      setWithdrawTarget(null);
    }
  }

  async function handleAssignSubject(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !overview || !assignSubjectId || !assignTeacherId) return;
    setAssigning(true);
    setError(null);
    try {
      await upsertSubjectAssignment(token, {
        classSectionId: overview.classSection._id,
        subjectId: assignSubjectId,
        teacherUserId: assignTeacherId,
      });
      setAssignSubjectId('');
      setAssignTeacherId('');
      setShowAssignForm(false);
      await loadWorkspace();
      toast.success('Subject & teacher assigned.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to assign subject');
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
      await loadWorkspace();
      toast.success('Teacher unassigned; the subject remains linked to this class.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to unassign teacher');
    }
  }

  async function handleUpdateAssignmentTeacher(assignment: SubjectAssignment) {
    const token = getAccessToken();
    if (!token || !overview) return;
    setSavingAssignment(true);
    setError(null);
    try {
      if (editAssignmentTeacherId) {
        await upsertSubjectAssignment(token, {
          classSectionId: overview.classSection._id,
          subjectId: getRefId(assignment.subjectId),
          teacherUserId: editAssignmentTeacherId,
        });
      } else {
        await unassignSubjectTeacher(token, assignment._id);
      }
      setEditingAssignmentId(null);
      setEditAssignmentTeacherId('');
      await loadWorkspace();
      toast.success(
        editAssignmentTeacherId
          ? 'Subject teacher updated.'
          : 'Teacher unassigned; the subject remains linked to this class.',
      );
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update subject teacher');
    } finally {
      setSavingAssignment(false);
    }
  }

  async function handleChangeHomeroom(nextTeacherId: string) {
    const token = getAccessToken();
    if (!token || !overview) return;
    setError(null);
    try {
      await updateClassSection(token, overview.classSection._id, {
        homeroomTeacherId: nextTeacherId || null,
      });
      await loadWorkspace();
      toast.success('Class teacher updated.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update class teacher');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !overview) return;
    setSavingSettings(true);
    setError(null);
    try {
      await updateClassSection(token, overview.classSection._id, {
        name: editName.trim(),
        section: editSection.trim().toUpperCase(),
        gradeLevelId: editGradeId,
        capacity: editCapacity.trim() ? Number(editCapacity) : null,
        homeroomTeacherId: editHomeroomId || null,
      });
      await loadWorkspace();
      toast.success('Class settings saved.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save class settings');
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleDeleteClass() {
    const token = getAccessToken();
    if (!token || !overview) return;
    setDeletingClass(true);
    setError(null);
    try {
      await deleteClassSection(token, overview.classSection._id);
      router.push(`/dashboard/academics-setup/classes?yearId=${overview.academicYear._id}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete class');
      setConfirmDeleteOpen(false);
    } finally {
      setDeletingClass(false);
    }
  }

  if (loading && !overview) {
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
        <p className="text-sm text-red-600">{error ?? 'Class not found.'}</p>
        <Link
          href="/dashboard/academics-setup/classes"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Classes
        </Link>
      </div>
    );
  }

  const { classSection, academicYear, gradeLevel, terms, selectedTerm, stats } = overview;

  const workspaceTiles = [
    {
      title: 'Students',
      subtitle: `${stats.enrolledStudents} enrolled${classSection.capacity ? ` / ${classSection.capacity} seats` : ''}`,
      icon: Users,
      accent: 'bg-blue-50 text-blue-600',
      onClick: () => setTab('students'),
    },
    {
      title: 'Teachers',
      subtitle: `${stats.teacherCount} assigned teacher${stats.teacherCount === 1 ? '' : 's'}`,
      icon: UserCheck,
      accent: 'bg-purple-50 text-[var(--krakye-purple)]',
      onClick: () => setTab('teachers'),
    },
    {
      title: 'Subjects',
      subtitle: `${stats.subjectCount} subject${stats.subjectCount === 1 ? '' : 's'} offered`,
      icon: BookOpen,
      accent: 'bg-teal-50 text-teal-600',
      onClick: () => setTab('subjects'),
    },
    {
      title: 'Attendance',
      subtitle:
        stats.attendanceRate !== null
          ? `${stats.attendanceRate}% this term`
          : 'Open daily roll call',
      icon: CalendarCheck,
      accent: 'bg-emerald-50 text-emerald-600',
      onClick: () => setTab('attendance'),
    },
    {
      title: 'Assessments',
      subtitle: `${stats.assessmentCount} assessment${stats.assessmentCount === 1 ? '' : 's'} this term`,
      icon: ClipboardCheck,
      accent: 'bg-amber-50 text-amber-600',
      onClick: () => setTab('assessments'),
    },
    {
      title: 'Class Settings',
      subtitle: 'Name, capacity & class teacher',
      icon: Settings,
      accent: 'bg-gray-100 text-gray-700',
      onClick: () => setTab('settings'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Term Context */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-[var(--krakye-muted)]">
          <Link
            href={`/dashboard/academics-setup/classes?yearId=${academicYear._id}`}
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--krakye-purple)] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Classes
          </Link>
          <span>/</span>
          <span>{academicYear.name}</span>
          <span>/</span>
          <span className="font-semibold text-[var(--krakye-text)]">{classSection.name}</span>
        </div>

        {terms.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--krakye-muted)]">Term context:</span>
            <StyledSelect
              value={selectedTermId}
              onChange={(e) => void handleTermSwitch(e.target.value)}
              className="rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--krakye-text)] focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
            >
              {terms.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} {t.isCurrent ? '(Current)' : ''}
                </option>
              ))}
            </StyledSelect>
          </div>
        )}
      </div>

      {/* Hero Banner */}
      <div className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white p-6 sm:p-8 shadow-sm">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wider text-purple-200">
                {academicYear.name}
                {selectedTerm ? ` · ${selectedTerm.name}` : ''}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                Active
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{classSection.name}</h1>

            <div className="flex items-center gap-3 flex-wrap text-xs text-purple-100/90">
              {gradeLevel && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10">
                  <GraduationCap className="w-3.5 h-3.5 text-purple-200" />
                  {gradeLevel.name}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-white/10">
                Section {classSection.section}
              </span>
              {classSection.capacity && (
                <span className="px-2.5 py-1 rounded-full bg-white/10">
                  Capacity: {stats.enrolledStudents} / {classSection.capacity}
                </span>
              )}
            </div>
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

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          label="Students"
          value={stats.enrolledStudents}
          icon={<Users />}
          description={classSection.capacity ? `of ${classSection.capacity} seats` : 'Enrolled in class'}
          className="min-w-0"
        />
        <KpiCard
          label="Subjects"
          value={stats.subjectCount}
          icon={<BookOpen />}
          accent="blue"
          description="Assigned to class"
          className="min-w-0"
        />
        <KpiCard
          label="Teachers"
          value={stats.teacherCount}
          icon={<GraduationCap />}
          accent="green"
          description="Homeroom and subject staff"
          className="min-w-0"
        />
        <KpiCard
          label="Attendance"
          value={stats.attendanceRate !== null ? `${stats.attendanceRate}%` : '—'}
          icon={<CalendarCheck />}
          accent="amber"
          description={selectedTerm ? selectedTerm.name : 'Academic year'}
          className="min-w-0"
        />
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--krakye-border)] pb-3">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'students', label: `Students (${currentEnrollments.length})` },
            { id: 'teachers', label: `Teachers (${stats.teacherCount})` },
            { id: 'subjects', label: `Subjects (${assignments.length})` },
            { id: 'attendance', label: 'Attendance' },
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
          <div className="xl:col-span-2 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">Class Workspace</h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Manage class-level roster & subjects or review term-level attendance & assessments.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {workspaceTiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.title}
                    type="button"
                    onClick={tile.onClick}
                    className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left w-full cursor-pointer"
                  >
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
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                Class-Level vs Term-Level
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--krakye-muted)]">Academic Year</span>
                  <span className="font-semibold text-[var(--krakye-text)]">
                    {academicYear.name}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--krakye-muted)]">Grade Level</span>
                  <span className="font-semibold text-[var(--krakye-text)]">
                    {gradeLevel?.name ?? '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--krakye-muted)]">Active Term Context</span>
                  <span className="font-semibold text-[var(--krakye-text)]">
                    {selectedTerm?.name ?? '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--krakye-muted)]">Term Assessments</span>
                  <span className="font-semibold text-[var(--krakye-text)]">
                    {stats.assessmentCount}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: STUDENTS */}
      {tab === 'students' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search student name or admission no..."
                className="w-full rounded-xl border border-[var(--krakye-border)] bg-white pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--krakye-border)] bg-gray-100/90 p-1">
                <button
                  type="button"
                  onClick={() => setStudentViewMode('grid')}
                  aria-label="Grid view"
                  aria-pressed={studentViewMode === 'grid'}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    studentViewMode === 'grid'
                      ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Grid
                </button>
                <button
                  type="button"
                  onClick={() => setStudentViewMode('list')}
                  aria-label="List view"
                  aria-pressed={studentViewMode === 'list'}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    studentViewMode === 'list'
                      ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  List
                </button>
              </div>
              <Link
                href={`/dashboard/admissions?yearId=${academicYear._id}`}
                className="px-3 py-2 rounded-full border border-[var(--krakye-border)] bg-white text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 transition"
              >
                Open Admissions
              </Link>
              <button
                type="button"
                onClick={() => setPromotionOpen(true)}
                className="px-3 py-2 rounded-full border border-[var(--krakye-border)] bg-white text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 transition cursor-pointer"
              >
                Promote Class
              </button>
              {admissions.open ? (
                <button
                  type="button"
                  onClick={() => {
                    setEnrollStudentId('');
                    setEnrollSearch('');
                    setShowEnrollForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Add Student
                </button>
              ) : (
                <span
                  title={admissions.closedReason ?? undefined}
                  className="px-3 py-2 rounded-full bg-gray-100 text-xs font-semibold text-gray-500"
                >
                  Admissions Closed
                </span>
              )}
            </div>
          </div>

          {showEnrollForm && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4"
              onKeyDown={(e) => { if (e.key === 'Escape' && !enrolling) setShowEnrollForm(false); }}
            >
              <form
                onSubmit={handleEnrollStudent}
                role="dialog"
                aria-modal="true"
                aria-labelledby="enroll-student-title"
                className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-3xl border border-purple-100 bg-[var(--krakye-surface)] p-6 shadow-xl"
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-5 w-5 text-[var(--krakye-purple)]" />
                    <div>
                      <h2 id="enroll-student-title" className="text-base font-bold text-[var(--krakye-text)]">Add student to {classSection.name}</h2>
                      <p className="text-xs text-[var(--krakye-muted)]">{academicYear.name}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEnrollForm(false)}
                    disabled={enrolling}
                    aria-label="Close"
                    className="rounded-full p-1.5 text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="relative mb-3">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    autoFocus
                    type="search"
                    value={enrollSearch}
                    onChange={(e) => setEnrollSearch(e.target.value)}
                    placeholder="Search by name or student ID"
                    aria-label="Search students"
                    className="w-full rounded-xl border border-[var(--krakye-border)] bg-white py-2.5 pl-9 pr-3 text-sm focus:border-[var(--krakye-purple)] focus:outline-none"
                  />
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-gray-200/70 bg-white" role="listbox" aria-label="Students">
                  {enrollCandidates.length === 0 ? (
                    <p className="px-4 py-10 text-center text-xs text-[var(--krakye-muted)]">
                      {availableStudents.length === 0 ? 'Every student is already in this class.' : 'No students match your search.'}
                    </p>
                  ) : (
                    enrollCandidates.map((s, index) => {
                      const selected = enrollStudentId === s._id;
                      return (
                        <button
                          key={s._id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => setEnrollStudentId(selected ? '' : s._id)}
                          className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition cursor-pointer ${index > 0 ? 'border-t border-gray-100' : ''} ${
                            selected ? 'bg-[var(--krakye-tint)]' : 'hover:bg-gray-50'
                          }`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-[10px] font-bold text-[var(--krakye-purple)]">
                            {s.photoUrl ? (
                              <Image src={s.photoUrl} alt="" width={32} height={32} unoptimized={!canOptimizeImage(s.photoUrl)} className="h-full w-full object-cover" />
                            ) : `${s.firstName[0] ?? ''}${s.lastName[0] ?? ''}`.toUpperCase()}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-gray-800">{s.firstName} {s.lastName}</span>
                            <span className="block truncate text-[11px] font-mono text-gray-500">{s.studentNumber || 'No student ID'}</span>
                          </span>
                          {formerStudentIds.has(s._id) ? (
                            <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">Was in this class</span>
                          ) : null}
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              selected ? 'border-[var(--krakye-purple)] bg-[var(--krakye-purple)] text-white' : 'border-gray-300'
                            }`}
                          >
                            {selected ? <Check className="h-3 w-3" /> : null}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <p className="text-[11px] text-[var(--krakye-muted)]">
                    {enrollCandidates.length} of {availableStudents.length} students
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEnrollForm(false)}
                      disabled={enrolling}
                      className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={enrolling || !enrollStudentId}
                      className="rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                    >
                      {enrolling ? 'Adding...' : 'Enroll in class'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {filteredEnrollments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No students match your filter in {classSection.name}.
            </div>
          ) : (
            studentViewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-start">
                {filteredEnrollments.map((enr) => {
                  const st = studentById.get(enr.studentId);
                  const studentName = st ? `${st.firstName} ${st.lastName}` : enr.studentId;
                  const initials = st
                    ? `${st.firstName[0] ?? ''}${st.lastName[0] ?? ''}`.toUpperCase()
                    : '?';
                  return (
                    <div
                      key={enr._id}
                      className="rounded-2xl border border-purple-100/80 bg-[#F7F5FC] p-3.5 transition-all hover:border-[var(--krakye-purple)]/50 hover:shadow-md"
                    >
                      <Link
                        href={`/dashboard/people/students/${enr.studentId}`}
                        className="group flex min-w-0 items-center justify-between gap-2.5"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--krakye-purple)]/30 bg-[var(--krakye-tint)] text-xs font-bold text-[var(--krakye-purple)]">
                            {st?.photoUrl ? (
                              <Image src={st.photoUrl} alt="" width={44} height={44} unoptimized={!canOptimizeImage(st.photoUrl)} className="h-full w-full object-cover" />
                            ) : initials}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold text-gray-900 group-hover:text-[var(--krakye-purple)]">
                              {studentName}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-gray-500">
                              {st?.studentNumber || 'Student ID unavailable'}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-gray-400 transition group-hover:translate-x-0.5 group-hover:text-[var(--krakye-purple)]" />
                      </Link>
                      {enr.status === 'enrolled' ? (
                        <button
                          type="button"
                          onClick={() => setWithdrawTarget({ enrollmentId: enr._id, name: st ? `${st.firstName} ${st.lastName}` : 'this student' })}
                          className="mt-3 w-full rounded-full border border-[var(--krakye-border)] bg-white px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:border-red-200 hover:bg-red-50 cursor-pointer"
                        >
                          Withdraw from class
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-gray-200/70 bg-white">
                <div className="hidden grid-cols-[2.5rem_1.5fr_1fr_8rem] items-center gap-3 bg-gray-50/90 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400 sm:grid">
                  <span>#</span>
                  <span>Student</span>
                  <span>Student ID</span>
                  <span className="text-right">Actions</span>
                </div>
                {filteredEnrollments.map((enr, index) => {
                  const st = studentById.get(enr.studentId);
                  const studentName = st ? `${st.firstName} ${st.lastName}` : enr.studentId;
                  const initials = st
                    ? `${st.firstName[0] ?? ''}${st.lastName[0] ?? ''}`.toUpperCase()
                    : '?';
                  return (
                    <div
                      key={enr._id}
                      className="group grid grid-cols-1 items-center gap-3 border-t border-gray-100 px-4 py-3 transition-colors hover:bg-[var(--krakye-tint)]/35 sm:grid-cols-[2.5rem_1.5fr_1fr_8rem]"
                    >
                      <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500 sm:flex">
                        {index + 1}
                      </span>
                      <Link
                        href={`/dashboard/people/students/${enr.studentId}`}
                        className="group flex min-w-0 items-center gap-2.5"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-[10px] font-bold text-[var(--krakye-purple)]">
                          {st?.photoUrl ? (
                            <Image src={st.photoUrl} alt="" width={32} height={32} unoptimized={!canOptimizeImage(st.photoUrl)} className="h-full w-full object-cover" />
                          ) : initials}
                        </span>
                        <span className="truncate text-sm font-medium text-gray-800 transition group-hover:text-[var(--krakye-purple)]">
                          {studentName}
                        </span>
                      </Link>
                      <span className="text-xs font-mono text-[var(--krakye-muted)]">
                        {st?.studentNumber || '—'}
                      </span>
                      <span className="flex justify-end">
                        {enr.status === 'enrolled' ? (
                          <button
                            type="button"
                            onClick={() => setWithdrawTarget({ enrollmentId: enr._id, name: studentName })}
                            className="rounded-full border border-gray-200 px-2.5 py-1 text-[11px] font-semibold text-red-600 transition hover:border-red-200 hover:bg-red-50 cursor-pointer"
                          >
                            Withdraw
                          </button>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {formerEnrollments.length > 0 ? (
            <div className="space-y-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--krakye-text)]">Former students ({formerEnrollments.length})</h3>
                <p className="text-xs text-[var(--krakye-muted)]">
                  No longer in this class. Their attendance and grades are kept.
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-gray-200/70 bg-white">
                {formerEnrollments.map((enr, index) => {
                  const st = studentById.get(enr.studentId);
                  const studentName = st ? `${st.firstName} ${st.lastName}` : enr.studentId;
                  const canReenroll = enr.status === 'withdrawn' || enr.status === 'transferred';
                  return (
                    <div
                      key={enr._id}
                      className={`grid grid-cols-1 items-center gap-3 px-4 py-3 sm:grid-cols-[1.5fr_1fr_7rem_8rem] ${index > 0 ? 'border-t border-gray-100' : ''}`}
                    >
                      <Link
                        href={`/dashboard/people/students/${enr.studentId}`}
                        className="truncate text-sm font-medium text-gray-600 transition hover:text-[var(--krakye-purple)]"
                      >
                        {studentName}
                      </Link>
                      <span className="text-xs font-mono text-[var(--krakye-muted)]">{st?.studentNumber || '—'}</span>
                      <span>
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold capitalize text-rose-700">
                          {enr.status}
                        </span>
                      </span>
                      <span className="flex justify-end">
                        {canReenroll ? (
                          <button
                            type="button"
                            disabled={reenrollingId !== null}
                            onClick={() => void handleReenroll(enr._id)}
                            className="rounded-full border border-gray-200 px-2.5 py-1 text-[11px] font-semibold text-[var(--krakye-purple)] transition hover:border-[var(--krakye-purple)]/40 hover:bg-[var(--krakye-tint)] disabled:opacity-60 cursor-pointer"
                          >
                            {reenrollingId === enr._id ? 'Enrolling...' : 'Re-enroll'}
                          </button>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* TAB: TEACHERS */}
      {tab === 'teachers' && (
        <div className="space-y-5">
          {/* Class Teacher Assignment */}
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--krakye-purple)]/30 bg-[var(--krakye-tint)] text-xs font-bold text-[var(--krakye-purple)]">
                {classTeacher?.photoUrl ? (
                  <Image src={classTeacher.photoUrl} alt="" width={44} height={44} unoptimized={!canOptimizeImage(classTeacher.photoUrl)} className="h-full w-full object-cover" />
                ) : classTeacher ? (
                  `${classTeacher.firstName[0] ?? ''}${classTeacher.lastName[0] ?? ''}`.toUpperCase()
                ) : (
                  <UserCheck className="h-5 w-5" />
                )}
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                  {classTeacher ? `${classTeacher.firstName} ${classTeacher.lastName}` : 'Class Teacher (Homeroom)'}
                </h3>
                <p className="truncate text-xs text-[var(--krakye-muted)]">
                  {classTeacher?.email || `Primary homeroom teacher for ${classSection.name}`}
                </p>
              </div>
            </div>
            <StyledSelect
              value={classSection.homeroomTeacherId ?? ''}
              onChange={(e) => void handleChangeHomeroom(e.target.value)}
              className="rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-xs font-semibold bg-white min-w-[220px]"
            >
              <option value="">Unassigned</option>
              {teachers.map((t) => (
                <option key={t.userId} value={t.userId}>
                  {t.firstName} {t.lastName}
                </option>
              ))}
            </StyledSelect>
          </div>

          {/* Subject Teachers */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--krakye-text)]">Subject Teachers</h3>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Teachers assigned to subjects in this class.
                </p>
              </div>
            </div>
            {teacherAssignmentsGrouped.size === 0 ? (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-8 text-center text-xs text-[var(--krakye-muted)]">
                No subject teachers assigned yet. Assign subjects & teachers in the Subjects tab.
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-gray-200/70 bg-white">
                <div className="hidden grid-cols-[2.5rem_1.5fr_2fr] items-center gap-3 bg-gray-50/90 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400 sm:grid">
                  <span>#</span>
                  <span>Teacher</span>
                  <span>Subjects</span>
                </div>
                {Array.from(teacherAssignmentsGrouped.entries()).map(([tId, list], index) => {
                  const t = teacherById.get(tId);
                  return (
                    <div
                      key={tId}
                      className="grid grid-cols-1 items-start gap-3 border-t border-gray-100 px-4 py-3 transition-colors hover:bg-[var(--krakye-tint)]/35 sm:grid-cols-[2.5rem_1.5fr_2fr]"
                    >
                      <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500 sm:flex">
                        {index + 1}
                      </span>
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-[10px] font-bold text-[var(--krakye-purple)]">
                          {t?.photoUrl ? (
                            <Image src={t.photoUrl} alt="" width={32} height={32} unoptimized={!canOptimizeImage(t.photoUrl)} className="h-full w-full object-cover" />
                          ) : t ? (
                            `${t.firstName[0] ?? ''}${t.lastName[0] ?? ''}`.toUpperCase()
                          ) : '?'}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-gray-800">
                            {t ? `${t.firstName} ${t.lastName}` : tId}
                          </p>
                          {t?.email ? <p className="truncate text-[11px] text-[var(--krakye-muted)]">{t.email}</p> : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {list.map((a) => {
                          const subId = getRefId(a.subjectId);
                          const sub = typeof a.subjectId === 'object' ? a.subjectId : subjectById.get(subId);
                          return (
                            <span
                              key={a._id}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-bg)] px-2.5 py-1 text-xs font-medium text-[var(--krakye-text)]"
                            >
                              {sub?.name ?? subId}
                              <button
                                type="button"
                                onClick={() => void handleUnassignSubjectTeacher(a._id)}
                                aria-label={`Unassign teacher from ${sub?.name ?? 'subject'}`}
                                className="text-[var(--krakye-muted)] hover:text-red-600 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: SUBJECTS */}
      {tab === 'subjects' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">Subjects Offered</h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Assign subjects and subject teachers for {classSection.name}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAssignSubjectId('');
                setAssignTeacherId('');
                setShowAssignForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Assign Subject
            </button>
          </div>

          <Modal
            open={showAssignForm}
            onClose={() => setShowAssignForm(false)}
            busy={assigning}
            onSubmit={handleAssignSubject}
            icon={BookOpen}
            size="lg"
            title={`Assign a subject to ${classSection.name}`}
            subtitle="Choose a subject that has no teacher yet, then who will teach it."
            footer={
              <>
                <ModalCancel onClick={() => setShowAssignForm(false)} disabled={assigning} />
                <ModalAction disabled={assigning || !assignSubjectId || !assignTeacherId}>
                  {assigning ? 'Saving...' : 'Assign Subject'}
                </ModalAction>
              </>
            }
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[var(--krakye-text)]">Subject</p>
                <PickList
                  label="Subjects"
                  items={availableSubjects.map((s) => ({
                    id: s._id,
                    title: s.name,
                    subtitle: s.code,
                    icon: <BookOpen className="h-4 w-4" />,
                    keywords: s.code,
                  }))}
                  selected={assignSubjectId ? [assignSubjectId] : []}
                  onChange={(ids) => setAssignSubjectId(ids[0] ?? '')}
                  searchPlaceholder="Search subjects"
                  emptyText={subjects.length ? 'Every subject in this class already has a teacher.' : 'No subjects have been set up yet.'}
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
              No subjects assigned to {classSection.name} yet.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-gray-200/70 bg-white">
              <div className="hidden grid-cols-[2.5rem_1.5fr_0.8fr_1.5fr_12rem] items-center gap-3 bg-gray-50/90 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400 sm:grid">
                <span>#</span>
                <span>Subject</span>
                <span>Code</span>
                <span>Teacher</span>
                <span className="text-right">Actions</span>
              </div>
              {assignments.map((a, index) => {
                const subId = getRefId(a.subjectId);
                const tId = getRefId(a.teacherUserId);
                const isEditing = editingAssignmentId === a._id;
                const sub =
                  typeof a.subjectId === 'object' ? a.subjectId : subjectById.get(subId);
                const t =
                  typeof a.teacherUserId === 'object'
                    ? a.teacherUserId
                    : teacherById.get(tId);
                return (
                  <div
                    key={a._id}
                    className="grid grid-cols-1 items-start gap-3 border-t border-gray-100 px-4 py-3 transition-colors hover:bg-[var(--krakye-tint)]/35 sm:grid-cols-[2.5rem_1.5fr_0.8fr_1.5fr_12rem] sm:items-center"
                  >
                    <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500 sm:flex">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                        Subject
                      </span>
                      <p className="truncate text-sm font-medium text-gray-800">
                        {sub?.name ?? subId}
                      </p>
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                        Code
                      </span>
                      <p className="truncate text-sm text-gray-600">{sub?.code ?? '—'}</p>
                    </div>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                        Teacher
                      </span>
                      {isEditing ? (
                        <>
                          <label htmlFor={`assignment-teacher-${a._id}`} className="sr-only">
                            Teacher for {sub?.name ?? 'subject'}
                          </label>
                          <StyledSelect
                            id={`assignment-teacher-${a._id}`}
                            value={editAssignmentTeacherId}
                            onChange={(e) => setEditAssignmentTeacherId(e.target.value)}
                            disabled={savingAssignment}
                            className="w-full rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-2 text-xs"
                          >
                            <option value="">Unassigned</option>
                            {teachers.map((teacher) => (
                              <option key={teacher.userId} value={teacher.userId}>
                                {teacher.firstName} {teacher.lastName}
                              </option>
                            ))}
                          </StyledSelect>
                        </>
                      ) : (
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--krakye-tint)] text-[10px] font-bold text-[var(--krakye-purple)]">
                            {t?.photoUrl ? (
                              <Image src={t.photoUrl} alt="" width={32} height={32} unoptimized={!canOptimizeImage(t.photoUrl)} className="h-full w-full object-cover" />
                            ) : t ? (
                              `${t.firstName[0] ?? ''}${t.lastName[0] ?? ''}`.toUpperCase()
                            ) : '?'}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-gray-800">
                              {t ? `${t.firstName} ${t.lastName}` : 'Unassigned'}
                            </p>
                            {t?.email && (
                              <p className="truncate text-[11px] text-[var(--krakye-muted)]">
                                {t.email}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            disabled={savingAssignment || editAssignmentTeacherId === tId}
                            onClick={() => void handleUpdateAssignmentTeacher(a)}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--krakye-purple)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                          >
                            <Save className="h-3.5 w-3.5" />
                            Save
                          </button>
                          <button
                            type="button"
                            disabled={savingAssignment}
                            onClick={() => {
                              setEditingAssignmentId(null);
                              setEditAssignmentTeacherId('');
                            }}
                            className="rounded-full border border-[var(--krakye-border)] px-3 py-2 text-xs font-semibold text-[var(--krakye-muted)] disabled:opacity-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAssignmentId(a._id);
                              setEditAssignmentTeacherId(tId);
                            }}
                            aria-label={`Change teacher for ${sub?.name ?? 'subject'}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--krakye-border)] px-3 py-2 text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Change Teacher
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUnassignSubjectTeacher(a._id)}
                            aria-label={`Unassign teacher from ${sub?.name ?? 'subject'}`}
                            title="Unassign teacher"
                            className="p-2 rounded-full text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                          >
                            <UserMinus className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: ATTENDANCE */}
      {tab === 'attendance' && (
        <ClassAttendanceWorkspace
          className={classSection.name}
          gradeLevelId={classSection.gradeLevelId}
          academicYearId={academicYear._id}
          termId={selectedTerm?._id}
        />
      )}

      {/* TAB: ASSESSMENTS */}
      {tab === 'assessments' && (
        <ClassAssessmentsPanel
          key={selectedTerm?._id ?? 'no-term'}
          classSectionId={classSection._id}
          className={classSection.name}
          academicYearId={academicYear._id}
          termId={selectedTerm?._id}
          termName={selectedTerm?.name}
          assignments={assignments}
          subjectNames={subjectById}
          onAssessmentsChanged={() => void loadWorkspace(selectedTermId || undefined)}
        />
      )}

      {/* TAB: PERFORMANCE */}
      {tab === 'performance' && (
        <div className="space-y-4">
          {!performance || performance.overallAverage === null ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No graded assessment data for {classSection.name} yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
                <p className="text-xs font-semibold text-[var(--krakye-muted)] flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[var(--krakye-purple)]" />
                  Class Average
                </p>
                <p className="text-3xl font-bold text-[var(--krakye-text)]">
                  {performance.overallAverage}%
                </p>
                <p className="text-xs text-[var(--krakye-muted)]">
                  {performance.totalEntries} score entries
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
                <p className="text-sm font-bold text-[var(--krakye-text)]">Subject Averages</p>
                <div className="space-y-2">
                  {performance.bySubject.map((s) => {
                    const sub = subjectById.get(s.id);
                    return (
                      <div key={s.id} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold">{sub?.name ?? s.id}</span>
                          <span>{s.average}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--krakye-purple)]"
                            style={{ width: `${s.average}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
                <p className="text-sm font-bold text-[var(--krakye-text)]">Top Students</p>
                <div className="space-y-2">
                  {performance.topStudents.map((stItem) => {
                    const st = studentById.get(stItem.id);
                    return (
                      <div
                        key={stItem.id}
                        className="flex items-center justify-between text-xs"
                      >
                        <Link
                          href={`/dashboard/people/students/${stItem.id}`}
                          className="font-semibold text-[var(--krakye-text)] hover:text-[var(--krakye-purple)]"
                        >
                          {st ? `${st.firstName} ${st.lastName}` : stItem.id}
                        </Link>
                        <span className="font-bold text-emerald-600">{stItem.average}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: TIMETABLE */}
      {tab === 'timetable' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--krakye-text)] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--krakye-purple)]" />
              Class Timetable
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
                const sub = subjectById.get(slot.subjectId);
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
                      {sub?.name ?? slot.subjectId}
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
            <h2 className="text-base font-bold text-[var(--krakye-text)]">Class Settings</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Class Name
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
                  Section
                </label>
                <input
                  type="text"
                  required
                  value={editSection}
                  onChange={(e) => setEditSection(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Grade Level
                </label>
                <StyledSelect
                  value={editGradeId}
                  onChange={(e) => setEditGradeId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  {grades.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.name}
                    </option>
                  ))}
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Capacity (Optional)
                </label>
                <input
                  type="number"
                  min={1}
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(e.target.value)}
                  placeholder="e.g. 40"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Class Teacher (Homeroom)
                </label>
                <StyledSelect
                  value={editHomeroomId}
                  onChange={(e) => setEditHomeroomId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Unassigned</option>
                  {teachers.map((t) => (
                    <option key={t.userId} value={t.userId}>
                      {t.firstName} {t.lastName}
                    </option>
                  ))}
                </StyledSelect>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl bg-white border border-red-200 p-6 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-red-700">Danger Zone</h3>
            <p className="text-xs text-[var(--krakye-muted)]">
              Delete this class if it has no linked enrollments or records.
            </p>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full px-4 py-2.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition cursor-pointer"
            >
              Delete Class
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={withdrawTarget !== null}
        title="Withdraw student"
        description={`Withdraw ${withdrawTarget?.name ?? 'this student'} from ${classSection.name}? They will be marked as withdrawn and leave this class's roster.`}
        confirmLabel="Withdraw"
        busyLabel="Withdrawing..."
        busy={withdrawing}
        onCancel={() => { if (!withdrawing) setWithdrawTarget(null); }}
        onConfirm={() => { if (withdrawTarget) void handleRemoveEnrollment(withdrawTarget.enrollmentId); }}
      />
      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete Class"
        description={`Are you sure you want to delete ${classSection.name}? This cannot be undone.`}
        confirmLabel={deletingClass ? 'Deleting...' : 'Delete'}
        busy={deletingClass}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDeleteClass()}
      />
      <PromotionModal
        open={promotionOpen}
        onClose={() => setPromotionOpen(false)}
        yearId={overview?.academicYear._id}
        classId={classId}
      />
    </div>
  );
}
