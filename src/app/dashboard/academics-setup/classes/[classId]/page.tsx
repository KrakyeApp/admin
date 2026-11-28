'use client';

import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Plus,
  Save,
  Search,
  Settings,
  Trash2,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import {
  ApiClientError,
  createEnrollment,
  deleteClassSection,
  deleteSubjectAssignment,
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

function getRefId(val: string | { _id: string }): string {
  return typeof val === 'string' ? val : val._id;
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
  const [notice, setNotice] = useState<string | null>(null);

  // Students tab state
  const [studentSearch, setStudentSearch] = useState('');
  const [showEnrollForm, setShowEnrollForm] = useState(false);
  const [enrollStudentId, setEnrollStudentId] = useState('');
  const [enrolling, setEnrolling] = useState(false);

  // Subjects tab state
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Settings tab state
  const [editName, setEditName] = useState('');
  const [editSection, setEditSection] = useState('');
  const [editGradeId, setEditGradeId] = useState('');
  const [editCapacity, setEditCapacity] = useState('');
  const [editHomeroomId, setEditHomeroomId] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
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

  const enrolledStudentIds = useMemo(
    () => new Set(enrollments.map((e) => e.studentId)),
    [enrollments],
  );

  const availableStudents = useMemo(
    () => students.filter((s) => !enrolledStudentIds.has(s._id)),
    [students, enrolledStudentIds],
  );

  const filteredEnrollments = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return enrollments.filter((enr) => {
      if (!q) return true;
      const st = studentById.get(enr.studentId);
      if (!st) return false;
      const full = `${st.firstName} ${st.lastName} ${st.studentNumber ?? ''}`.toLowerCase();
      return full.includes(q);
    });
  }, [enrollments, studentById, studentSearch]);

  const classTeacher = overview?.classSection.homeroomTeacherId
    ? teacherById.get(overview.classSection.homeroomTeacherId)
    : undefined;

  const teacherAssignmentsGrouped = useMemo(() => {
    const map = new Map<string, SubjectAssignment[]>();
    for (const a of assignments) {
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
    setNotice(null);
    try {
      await createEnrollment(token, {
        studentId: enrollStudentId,
        academicYearId: overview.academicYear._id,
        classSectionId: overview.classSection._id,
        status: 'enrolled',
      });
      setEnrollStudentId('');
      setShowEnrollForm(false);
      await loadWorkspace();
      setNotice('Student added to class.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to enroll student');
    } finally {
      setEnrolling(false);
    }
  }

  async function handleRemoveEnrollment(enrollmentId: string) {
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setNotice(null);
    try {
      await updateEnrollment(token, enrollmentId, { status: 'withdrawn' });
      await loadWorkspace();
      setNotice('Student enrollment marked as withdrawn.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update enrollment');
    }
  }

  async function handleAssignSubject(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !overview || !assignSubjectId || !assignTeacherId) return;
    setAssigning(true);
    setError(null);
    setNotice(null);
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
      setNotice('Subject & teacher assigned.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to assign subject');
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
      await loadWorkspace();
      setNotice('Subject assignment removed.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to remove assignment');
    }
  }

  async function handleChangeHomeroom(nextTeacherId: string) {
    const token = getAccessToken();
    if (!token || !overview) return;
    setError(null);
    setNotice(null);
    try {
      await updateClassSection(token, overview.classSection._id, {
        homeroomTeacherId: nextTeacherId || null,
      });
      await loadWorkspace();
      setNotice('Class teacher updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update class teacher');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !overview) return;
    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      await updateClassSection(token, overview.classSection._id, {
        name: editName.trim(),
        section: editSection.trim().toUpperCase(),
        gradeLevelId: editGradeId,
        capacity: editCapacity.trim() ? Number(editCapacity) : null,
        homeroomTeacherId: editHomeroomId || null,
      });
      await loadWorkspace();
      setNotice('Class settings saved.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save class settings');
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
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete class');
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
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-sm font-semibold"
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
            <select
              value={selectedTermId}
              onChange={(e) => void handleTermSwitch(e.target.value)}
              className="rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--krakye-text)] focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
            >
              {terms.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} {t.isCurrent ? '(Current)' : ''}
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

          {/* Class Teacher Badge */}
          <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-4 border border-white/15 min-w-[220px]">
            <p className="text-[11px] uppercase tracking-wider text-purple-200 font-semibold">
              Class Teacher
            </p>
            {classTeacher ? (
              <div className="mt-2 flex items-center gap-3">
                {classTeacher.photoUrl ? (
                  <img
                    src={classTeacher.photoUrl}
                    alt={`${classTeacher.firstName} ${classTeacher.lastName}`}
                    className="w-9 h-9 rounded-full object-cover ring-2 ring-white/40"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-full bg-white/20 text-white text-xs font-bold flex items-center justify-center">
                    {classTeacher.firstName[0]}
                    {classTeacher.lastName[0]}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">
                    {classTeacher.firstName} {classTeacher.lastName}
                  </p>
                  <p className="text-[11px] text-purple-200 truncate">{classTeacher.email}</p>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-xs text-purple-200">Not assigned</p>
                <button
                  type="button"
                  onClick={() => setTab('teachers')}
                  className="text-xs font-semibold text-white underline cursor-pointer"
                >
                  Assign
                </button>
              </div>
            )}
          </div>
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
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Students</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {stats.enrolledStudents}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {classSection.capacity ? `of ${classSection.capacity} seats` : 'Enrolled in class'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Subjects</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {stats.subjectCount}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">Assigned to class</p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Teachers</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {stats.teacherCount}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            Homeroom & subject staff
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Attendance</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {stats.attendanceRate !== null ? `${stats.attendanceRate}%` : '—'}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {selectedTerm ? selectedTerm.name : 'Academic year'}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--krakye-border)] pb-3">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'students', label: `Students (${enrollments.length})` },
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
              <Link
                href={`/dashboard/admissions?yearId=${academicYear._id}`}
                className="px-3 py-2 rounded-xl border border-[var(--krakye-border)] bg-white text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 transition"
              >
                Open Admissions
              </Link>
              <button
                type="button"
                onClick={() => setShowEnrollForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                {showEnrollForm ? 'Close' : 'Add Student'}
              </button>
            </div>
          </div>

          {showEnrollForm && (
            <form
              onSubmit={handleEnrollStudent}
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 flex items-end gap-3 flex-wrap"
            >
              <div className="flex-1 min-w-[240px]">
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Select Student
                </label>
                <select
                  required
                  value={enrollStudentId}
                  onChange={(e) => setEnrollStudentId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Choose a student...</option>
                  {availableStudents.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.firstName} {s.lastName}
                      {s.studentNumber ? ` (${s.studentNumber})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={enrolling || !enrollStudentId}
                className="px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {enrolling ? 'Adding...' : 'Enroll in Class'}
              </button>
            </form>
          )}

          {filteredEnrollments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No students match your filter in {classSection.name}.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
              {filteredEnrollments.map((enr) => {
                const st = studentById.get(enr.studentId);
                return (
                  <div
                    key={enr._id}
                    className="p-4 flex items-center justify-between gap-4 hover:bg-[var(--krakye-bg)]/40 transition"
                  >
                    <Link
                      href={`/dashboard/people/students/${enr.studentId}`}
                      className="flex items-center gap-3 min-w-0 flex-1 group"
                    >
                      <span className="w-9 h-9 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-bold flex items-center justify-center shrink-0">
                        {st ? `${st.firstName[0]}${st.lastName[0]}` : '?'}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] truncate">
                          {st ? `${st.firstName} ${st.lastName}` : enr.studentId}
                        </p>
                        <p className="text-xs text-[var(--krakye-muted)] truncate">
                          {st?.studentNumber ? `ID: ${st.studentNumber} · ` : ''}
                          Status: {enr.status}
                        </p>
                      </div>
                    </Link>

                    {enr.status === 'enrolled' && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveEnrollment(enr._id)}
                        className="px-3 py-1.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer shrink-0"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: TEACHERS */}
      {tab === 'teachers' && (
        <div className="space-y-5">
          {/* Class Teacher Assignment */}
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                Class Teacher (Homeroom)
              </h3>
              <p className="text-xs text-[var(--krakye-muted)]">
                Primary homeroom teacher responsible for {classSection.name}.
              </p>
            </div>
            <select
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
            </select>
          </div>

          {/* Subject Teachers */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[var(--krakye-text)]">Subject Teachers</h3>
            {teacherAssignmentsGrouped.size === 0 ? (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-8 text-center text-xs text-[var(--krakye-muted)]">
                No subject teachers assigned yet. Assign subjects & teachers in the Subjects tab.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {Array.from(teacherAssignmentsGrouped.entries()).map(([tId, list]) => {
                  const t = teacherById.get(tId);
                  return (
                    <div
                      key={tId}
                      className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-bold flex items-center justify-center shrink-0">
                          {t ? `${t.firstName[0]}${t.lastName[0]}` : '?'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--krakye-text)] truncate">
                            {t ? `${t.firstName} ${t.lastName}` : tId}
                          </p>
                          <p className="text-xs text-[var(--krakye-muted)] truncate">
                            {list.length} subject{list.length === 1 ? '' : 's'} in{' '}
                            {classSection.name}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {list.map((a) => {
                          const subId = getRefId(a.subjectId);
                          const sub =
                            typeof a.subjectId === 'object'
                              ? a.subjectId
                              : subjectById.get(subId);
                          return (
                            <span
                              key={a._id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--krakye-bg)] text-xs font-medium text-[var(--krakye-text)]"
                            >
                              {sub?.name ?? subId}
                              <button
                                type="button"
                                onClick={() => void handleRemoveAssignment(a._id)}
                                aria-label={`Remove ${sub?.name ?? 'subject'}`}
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
              onClick={() => setShowAssignForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showAssignForm ? 'Close' : 'Assign Subject'}
            </button>
          </div>

          {showAssignForm && (
            <form
              onSubmit={handleAssignSubject}
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
            >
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
                disabled={assigning || !assignSubjectId || !assignTeacherId}
                className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {assigning ? 'Saving...' : 'Save Assignment'}
              </button>
            </form>
          )}

          {assignments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No subjects assigned to {classSection.name} yet.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
              {assignments.map((a) => {
                const subId = getRefId(a.subjectId);
                const tId = getRefId(a.teacherUserId);
                const sub =
                  typeof a.subjectId === 'object' ? a.subjectId : subjectById.get(subId);
                const t =
                  typeof a.teacherUserId === 'object'
                    ? a.teacherUserId
                    : teacherById.get(tId);
                return (
                  <div
                    key={a._id}
                    className="p-4 flex items-center justify-between gap-4 hover:bg-[var(--krakye-bg)]/40 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--krakye-text)] truncate">
                        {sub ? `${sub.name} (${sub.code})` : subId}
                      </p>
                      <p className="text-xs text-[var(--krakye-muted)] truncate">
                        Teacher: {t ? `${t.firstName} ${t.lastName}` : tId}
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

      {/* TAB: ATTENDANCE */}
      {tab === 'attendance' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--krakye-text)]">
              Class Attendance · {selectedTerm?.name ?? academicYear.name}
            </h2>
            <p className="text-xs text-[var(--krakye-muted)]">
              {stats.attendanceRate !== null
                ? `Average present/late rate for this term is ${stats.attendanceRate}%.`
                : 'No attendance records logged for this term yet.'}
            </p>
          </div>
          <Link
            href={`/dashboard/attendance?yearId=${academicYear._id}&classId=${classSection._id}`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold shrink-0"
          >
            <CalendarCheck className="w-4 h-4" />
            Open Daily Roll Call
          </Link>
        </div>
      )}

      {/* TAB: ASSESSMENTS */}
      {tab === 'assessments' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">
                Assessments · {selectedTerm?.name ?? academicYear.name}
              </h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                View assessments for {classSection.name} or open Exams to record scores.
              </p>
            </div>
            <Link
              href={`/dashboard/exams?yearId=${academicYear._id}${selectedTerm ? `&termId=${selectedTerm._id}` : ''}&classId=${classSection._id}&tab=assessments`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold"
            >
              <ClipboardCheck className="w-4 h-4" />
              Manage in Exams
            </Link>
          </div>

          {assessments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No assessments scheduled for {classSection.name} in{' '}
              {selectedTerm?.name ?? 'this term'}.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
              {assessments.map((a) => {
                const sub = subjectById.get(a.subjectId);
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
                        {sub?.name ?? a.subjectId} · Max Score: {a.maxScore}
                        {a.weight !== undefined ? ` · Weight: ${a.weight}%` : ''}
                      </p>
                    </div>
                    <Link
                      href={`/dashboard/exams?yearId=${academicYear._id}${selectedTerm ? `&termId=${selectedTerm._id}` : ''}&classId=${classSection._id}&tab=results`}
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
                      {sub?.name ?? slot.subjectId}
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
                <select
                  value={editGradeId}
                  onChange={(e) => setEditGradeId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  {grades.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.name}
                    </option>
                  ))}
                </select>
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
                <select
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
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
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
              className="w-full px-4 py-2.5 rounded-xl bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition cursor-pointer"
            >
              Delete Class
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete Class"
        description={`Are you sure you want to delete ${classSection.name}? This cannot be undone.`}
        confirmLabel={deletingClass ? 'Deleting...' : 'Delete'}
        busy={deletingClass}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDeleteClass()}
      />
    </div>
  );
}
