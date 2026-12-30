'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import { BookOpen, LayoutGrid, List, Pencil, Plus, School, Sparkles, Trash2, User, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import {
  ApiClientError,
  createClassSection,
  deleteClassSection,
  getAcademicYears,
  getClasses,
  getEnrollments,
  getGradeLevels,
  getMembers,
  getStudents,
  getSubjectAssignments,
  getSubjects,
  updateClassSection,
  upsertSubjectAssignment,
  unassignSubjectTeacher,
  type AcademicYear,
  type ClassSection,
  type Enrollment,
  type GradeLevel,
  type SchoolMember,
  type Student,
  type Subject,
  type SubjectAssignment,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { ListSkeleton } from '@/components/loading-states';

export default function ClassesPage() {
  const router = useRouter();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [assignments, setAssignments] = useState<SubjectAssignment[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);

  const [subjectModalClass, setSubjectModalClass] = useState<ClassSection | null>(null);
  const [savingAssignmentSubjectId, setSavingAssignmentSubjectId] = useState<string | null>(null);

  const [selectedYearId, setSelectedYearId] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [setupLoading, setSetupLoading] = useState(true);
  // The year whose classes are on screen: until it matches the selected year, they are still loading.
  const [classesYearId, setClassesYearId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [gradeLevelId, setGradeLevelId] = useState('');
  const [sameAsGrade, setSameAsGrade] = useState(false);
  const [name, setName] = useState('');
  const [section, setSection] = useState('');
  const [capacity, setCapacity] = useState('');
  const [homeroomTeacherId, setHomeroomTeacherId] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteClass, setConfirmDeleteClass] = useState<ClassSection | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Bulk generate from grade levels modal
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkSections, setBulkSections] = useState('');
  const [bulkCapacity, setBulkCapacity] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);

  const loadInitial = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const [yearsRes, gradesRes, teachersRes, subjectsRes, studentsRes] = await Promise.all([
        getAcademicYears(token),
        getGradeLevels(token),
        getMembers(token, 'teacher'),
        getSubjects(token),
        getStudents(token),
      ]);
      setYears(yearsRes.academicYears);
      setGrades(gradesRes.gradeLevels);
      setTeachers(teachersRes.members);
      setSubjects(subjectsRes.subjects);
      setStudents(studentsRes.students);

      if (yearsRes.academicYears.length > 0) {
        const paramYearId =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('yearId')
            : null;
        const matched = paramYearId
          ? yearsRes.academicYears.find((y) => y._id === paramYearId)
          : undefined;
        const current =
          matched ?? yearsRes.academicYears.find((y) => y.isCurrent) ?? yearsRes.academicYears[0];
        setSelectedYearId((prev) => prev || current._id);
      }
      if (gradesRes.gradeLevels.length > 0) {
        setGradeLevelId((prev) => prev || gradesRes.gradeLevels[0]._id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load class setup data.');
    } finally {
      setSetupLoading(false);
    }
  }, []);

  const loadClasses = useCallback(async (yearId: string) => {
    const token = getAccessToken();
    if (!token || !yearId) {
      setClasses([]);
      return;
    }
    try {
      const [res, assignRes, enrollRes] = await Promise.all([
        getClasses(token, { academicYearId: yearId }),
        getSubjectAssignments(token, { academicYearId: yearId }),
        getEnrollments(token, { academicYearId: yearId, status: 'enrolled' }),
      ]);
      setClasses(res.classes);
      setAssignments(assignRes.assignments);
      setEnrollments(enrollRes.enrollments);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load classes.');
    } finally {
      setClassesYearId(yearId);
    }
  }, []);

  const loading = setupLoading || (Boolean(selectedYearId) && classesYearId !== selectedYearId);

  useEffect(() => {
    void Promise.resolve().then(() => loadInitial());
  }, [loadInitial]);

  useEffect(() => {
    if (selectedYearId) {
      void Promise.resolve().then(() => loadClasses(selectedYearId));
    }
  }, [selectedYearId, loadClasses]);

  function openCreate() {
    setError(null);
    setEditingId(null);
    setSameAsGrade(false);
    setName('');
    setSection('');
    setCapacity('');
    setHomeroomTeacherId('');
    setModalOpen(true);
  }

  function isAutoSection(className: string, sec?: string): boolean {
    if (!sec) return true;
    const normalized = className
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, 16);
    return sec.toUpperCase() === normalized || sec.toUpperCase() === 'DEFAULT';
  }

  function openEdit(cls: ClassSection) {
    setError(null);
    setEditingId(cls._id);
    setGradeLevelId(cls.gradeLevelId);
    const matchedGrade = grades.find((g) => g._id === cls.gradeLevelId);
    setSameAsGrade(Boolean(matchedGrade && matchedGrade.name === cls.name));
    setName(cls.name);
    setSection(isAutoSection(cls.name, cls.section) ? '' : cls.section);
    setCapacity(cls.capacity ? String(cls.capacity) : '');
    setHomeroomTeacherId(cls.homeroomTeacherId ?? '');
    setModalOpen(true);
  }

  function handleGradeChange(newGradeId: string) {
    setGradeLevelId(newGradeId);
    if (sameAsGrade) {
      const matched = grades.find((g) => g._id === newGradeId);
      if (matched) setName(matched.name);
    }
  }

  function handleSameAsGradeToggle(checked: boolean) {
    setSameAsGrade(checked);
    if (checked) {
      const matched = grades.find((g) => g._id === gradeLevelId);
      if (matched) setName(matched.name);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !selectedYearId || !gradeLevelId) return;
    setError(null);
    setSaving(true);

    try {
      if (editingId) {
        await updateClassSection(token, editingId, {
          gradeLevelId,
          name: name.trim(),
          ...(section.trim() ? { section: section.trim().toUpperCase() } : {}),
          capacity: capacity ? Number(capacity) : null,
          homeroomTeacherId: homeroomTeacherId || null,
        });
      } else {
        await createClassSection(token, {
          academicYearId: selectedYearId,
          gradeLevelId,
          name: name.trim(),
          ...(section.trim() ? { section: section.trim().toUpperCase() } : {}),
          ...(capacity ? { capacity: Number(capacity) } : {}),
          ...(homeroomTeacherId ? { homeroomTeacherId } : {}),
        });
      }
      setModalOpen(false);
      await loadClasses(selectedYearId);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : editingId
            ? 'Failed to update class.'
            : 'Failed to create class.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteClass) return;
    const token = getAccessToken();
    if (!token) return;
    setError(null);
    setDeleting(true);

    try {
      await deleteClassSection(token, confirmDeleteClass._id);
      setConfirmDeleteClass(null);
      await loadClasses(selectedYearId);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete class.');
      setConfirmDeleteClass(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleBulkGenerate(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !selectedYearId || grades.length === 0) return;
    setError(null);
    setBulkSaving(true);

    const parsedSections = bulkSections
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const existingKeys = new Set(
      classes.map((c) => `${c.gradeLevelId}:${c.section.toUpperCase()}`),
    );

    try {
      for (const grade of grades) {
        if (parsedSections.length === 0) {
          const autoSec =
            grade.name
              .trim()
              .toUpperCase()
              .replace(/[^A-Z0-9]+/g, '')
              .slice(0, 16) || 'DEFAULT';
          if (existingKeys.has(`${grade._id}:${autoSec}`)) continue;

          await createClassSection(token, {
            academicYearId: selectedYearId,
            gradeLevelId: grade._id,
            name: grade.name,
            ...(bulkCapacity ? { capacity: Number(bulkCapacity) } : {}),
          });
        } else {
          for (const sec of parsedSections) {
            if (existingKeys.has(`${grade._id}:${sec}`)) continue;
            await createClassSection(token, {
              academicYearId: selectedYearId,
              gradeLevelId: grade._id,
              name: `${grade.name}${sec}`,
              section: sec,
              ...(bulkCapacity ? { capacity: Number(bulkCapacity) } : {}),
            });
          }
        }
      }
      setBulkModalOpen(false);
      await loadClasses(selectedYearId);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : 'Failed to generate classes from grades.',
      );
    } finally {
      setBulkSaving(false);
    }
  }

  const gradeMap = new Map(grades.map((g) => [g._id, g.name]));
  const gradeOrderMap = new Map(grades.map((g) => [g._id, g.order]));
  const teacherById = new Map(teachers.map((t) => [t.userId, t]));
  const sortedClasses = [...classes].sort((a, b) => {
    const orderDiff = (gradeOrderMap.get(a.gradeLevelId) ?? 999) - (gradeOrderMap.get(b.gradeLevelId) ?? 999);
    return orderDiff !== 0 ? orderDiff : a.name.localeCompare(b.name);
  });

  function getClassAssignments(classSectionId: string) {
    return assignments.filter((a) => {
      const cid = typeof a.classSectionId === 'string' ? a.classSectionId : a.classSectionId._id;
      return cid === classSectionId;
    });
  }

  async function handleAssignSubjectTeacher(
    classSectionId: string,
    subjectId: string,
    teacherUserId: string,
  ) {
    const token = getAccessToken();
    if (!token) return;
    setSavingAssignmentSubjectId(subjectId);
    setError(null);
    try {
      if (!teacherUserId) {
        const existing = getClassAssignments(classSectionId).find((a) => {
          const sid = typeof a.subjectId === 'string' ? a.subjectId : a.subjectId._id;
          return sid === subjectId;
        });
        if (existing) {
          await unassignSubjectTeacher(token, existing._id);
        }
      } else {
        await upsertSubjectAssignment(token, { classSectionId, subjectId, teacherUserId });
      }
      await loadClasses(selectedYearId);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update subject teacher.');
    } finally {
      setSavingAssignmentSubjectId(null);
    }
  }

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
<div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <School className="w-3.5 h-3.5" />
                Class Sections
              </span>
              {classes.length > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                  {classes.length} Class{classes.length === 1 ? '' : 'es'}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Classes</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Organize class sections, capacities, and homeroom teachers for each academic year.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
            {years.length > 0 && (
              <StyledSelect
                value={selectedYearId}
                onChange={(e) => setSelectedYearId(e.target.value)}
                aria-label="Select Academic Year"
                className="px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-white/25 bg-white/15 backdrop-blur-md text-white focus:outline-none cursor-pointer [&>option]:text-gray-900"
              >
                {years.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name} {y.isCurrent ? '(Current)' : ''}
                  </option>
                ))}
              </StyledSelect>
            )}
            <button
              type="button"
              disabled={!selectedYearId || grades.length === 0}
              onClick={() => {
                setError(null);
                setBulkSections('');
                setBulkCapacity('');
                setBulkModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 disabled:opacity-50 text-xs font-semibold transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Generate from Grades
            </button>
            <button
              type="button"
              disabled={!selectedYearId || grades.length === 0}
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 disabled:opacity-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Class
            </button>
          </div>
        </div>

  <BrandBannerIllustration />
</div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="bg-[var(--krakye-surface)] rounded-3xl p-5 sm:p-6 border border-[var(--krakye-border)]/70 shadow-sm">
        {loading ? (
          <ListSkeleton view={viewMode} label="Loading classes..." />
        ) : !selectedYearId || grades.length === 0 ? (
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <School className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              Academic Year &amp; Grade Levels required
            </p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              Create at least one Academic Year and Grade Level before adding classes.
            </p>
          </div>
        ) : classes.length === 0 ? (
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <School className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">No classes yet</p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              Click &ldquo;New Class&rdquo; or &ldquo;Generate from Grades&rdquo; to get started.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Toolbar: count + Grid/List toggle */}
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-[var(--krakye-muted)]">
                Showing {sortedClasses.length} class{sortedClasses.length === 1 ? '' : 'es'}
              </p>

              <div className="inline-flex items-center p-1 rounded-xl bg-gray-100/90 border border-gray-200/70">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Grid
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  List
                </button>
              </div>
            </div>

            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-2.5">
                {sortedClasses.map((cls, idx) => {
                  const gradeName = gradeMap.get(cls.gradeLevelId);
                  const showGradePill = Boolean(gradeName && gradeName !== cls.name);
                  const showSection = !isAutoSection(cls.name, cls.section);
                  const teacher = cls.homeroomTeacherId
                    ? teacherById.get(cls.homeroomTeacherId)
                    : undefined;
                  const studentMap = new Map(students.map((s) => [s._id, s]));
                  const enrolledInClass = enrollments
                    .filter((e) => e.classSectionId === cls._id)
                    .map((e) => studentMap.get(e.studentId))
                    .filter((s): s is Student => Boolean(s));
                  const enrolledCount = enrollments.filter(
                    (e) => e.classSectionId === cls._id,
                  ).length;
                  const previewStudents = enrolledInClass.slice(0, 2);
                  const subMeta = [
                    ...(showSection ? [`Section ${cls.section}`] : []),
                    ...(cls.capacity ? [`${cls.capacity} seats`] : []),
                  ];

                  return (
                    <div key={cls._id} className="relative pl-4">
                      {/* Vertical Timeline Rail */}
                      <div className="absolute left-[11px] top-3 bottom-3 w-px bg-gray-200/80" />

                      <div className="group relative flex items-center gap-3 rounded-2xl px-3.5 py-3.5 bg-gray-100/75 hover:bg-white border border-transparent hover:border-[var(--krakye-purple)] hover:shadow-xs transition-all duration-150 cursor-pointer">
                        <Link
                          href={`/dashboard/academics-setup/classes/${cls._id}`}
                          aria-label={`Open ${cls.name} class`}
                          className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--krakye-purple)]"
                        />

                        {/* Timeline Node */}
                        <span className="relative z-10 pointer-events-none -ml-6.5 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ring-4 ring-[var(--krakye-surface)] bg-gray-200/90 text-gray-500 group-hover:bg-gradient-to-br group-hover:from-[var(--krakye-purple)] group-hover:to-violet-500 group-hover:text-white transition-all group-hover:scale-110">
                          {idx + 1}
                        </span>

                        {/* Full-width content */}
                        <div className="relative z-10 pointer-events-none flex-1 min-w-0 space-y-2">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <p className="text-sm font-medium text-gray-700 group-hover:text-[var(--krakye-purple)] truncate transition">
                                  {cls.name}
                                </p>
                                {showGradePill && (
                                  <span className="px-1.5 py-px rounded bg-gray-200/70 text-[9px] font-semibold text-gray-500 shrink-0 leading-tight">
                                    {gradeName}
                                  </span>
                                )}
                              </div>

                              {/* Hover-reveal Edit & Delete */}
                              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEdit(cls)}
                                  aria-label={`Edit ${cls.name}`}
                                  className="pointer-events-auto p-1 rounded-full text-gray-400 hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteClass(cls)}
                                  aria-label={`Delete ${cls.name}`}
                                  className="pointer-events-auto p-1 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {subMeta.length > 0 && (
                              <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5 truncate">
                                {subMeta.join(' · ')}
                              </p>
                            )}

                            {/* Enrolled Students Preview */}
                            <div className="mt-2 flex items-center gap-2">
                              {previewStudents.length > 0 ? (
                                <div className="flex items-center -space-x-1.5">
                                  {previewStudents.map((st) =>
                                    st.photoUrl ? (
                                      <NextImage
                                        key={st._id}
                                        src={st.photoUrl} width={20} height={20} unoptimized={!canOptimizeImage(st.photoUrl)}
                                        alt={`${st.firstName} ${st.lastName}`}
                                        className="w-5 h-5 rounded-full object-cover ring-2 ring-white"
                                      />
                                    ) : (
                                      <span
                                        key={st._id}
                                        className="w-5 h-5 rounded-full bg-purple-100 text-[var(--krakye-purple)] text-[9px] font-bold flex items-center justify-center ring-2 ring-white"
                                      >
                                        {st.firstName[0]}
                                        {st.lastName[0]}
                                      </span>
                                    ),
                                  )}
                                </div>
                              ) : null}
                              <span className="text-[11px] font-medium text-[var(--krakye-muted)]">
                                {enrolledCount} student{enrolledCount === 1 ? '' : 's'}
                              </span>
                            </div>
                          </div>

                          {/* Homeroom Teacher + Subjects Row */}
                          <div className="pt-2 border-t border-gray-200/70 flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              {teacher ? (
                                <>
                                  {teacher.photoUrl ? (
                                    <NextImage
                                      src={teacher.photoUrl} width={24} height={24} unoptimized={!canOptimizeImage(teacher.photoUrl)}
                                      alt={`${teacher.firstName} ${teacher.lastName}`}
                                      className="w-6 h-6 rounded-full object-cover shrink-0 ring-1 ring-purple-200"
                                    />
                                  ) : (
                                    <span className="w-6 h-6 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-bold flex items-center justify-center shrink-0">
                                      {teacher.firstName[0]}
                                      {teacher.lastName[0]}
                                    </span>
                                  )}
                                  <div className="min-w-0 leading-tight">
                                    <p className="text-xs font-medium text-gray-700 truncate">
                                      {teacher.firstName} {teacher.lastName}
                                    </p>
                                    <p className="text-[10px] text-[var(--krakye-muted)]">
                                      Homeroom Teacher
                                    </p>
                                  </div>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openEdit(cls)}
                                  className="pointer-events-auto flex items-center gap-2 text-left text-[11px] text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] transition cursor-pointer min-w-0"
                                >
                                  <span className="w-6 h-6 rounded-full border border-dashed border-gray-300 flex items-center justify-center shrink-0">
                                    <User className="w-3 h-3" />
                                  </span>
                                  <span className="truncate">No homeroom teacher</span>
                                </button>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => setSubjectModalClass(cls)}
                              className="pointer-events-auto inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-gray-200 hover:border-[var(--krakye-purple)] text-[10px] font-semibold text-gray-600 hover:text-[var(--krakye-purple)] transition cursor-pointer shrink-0"
                            >
                              <BookOpen className="w-3 h-3" />
                              {getClassAssignments(cls._id).length > 0
                                ? `${getClassAssignments(cls._id).length} subj`
                                : 'Subjects'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* List View */
              <div className="rounded-2xl border border-gray-200/70 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
                    <tr>
                      <th className="w-12 px-4 py-2.5 font-semibold">#</th>
                      <th className="px-4 py-2.5 font-semibold">Class</th>
                      <th className="px-4 py-2.5 font-semibold">Capacity</th>
                      <th className="px-4 py-2.5 font-semibold">Homeroom Teacher</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {sortedClasses.map((cls, idx) => {
                      const gradeName = gradeMap.get(cls.gradeLevelId);
                      const showGradePill = Boolean(gradeName && gradeName !== cls.name);
                      const showSection = !isAutoSection(cls.name, cls.section);
                      const teacher = cls.homeroomTeacherId
                        ? teacherById.get(cls.homeroomTeacherId)
                        : undefined;
                      const href = `/dashboard/academics-setup/classes/${cls._id}`;

                      return (
                        <tr
                          key={cls._id}
                          onClick={() => router.push(href)}
                          className="group bg-white hover:bg-[var(--krakye-tint)]/35 transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-3">
                            <span className="flex w-6 h-6 rounded-full bg-gray-100 group-hover:bg-[var(--krakye-purple)] text-gray-500 group-hover:text-white text-[11px] font-bold items-center justify-center transition-colors">
                              {idx + 1}
                            </span>
                          </td>

                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <Link
                                href={href}
                                onClick={(e) => e.stopPropagation()}
                                className="whitespace-nowrap text-sm font-medium text-gray-800 group-hover:text-[var(--krakye-purple)] transition"
                              >
                                {cls.name}
                              </Link>
                              {showGradePill && (
                                <span className="whitespace-nowrap px-1.5 py-px rounded bg-gray-100 text-[10px] font-semibold text-gray-500 shrink-0">
                                  {gradeName}
                                </span>
                              )}
                              {showSection && (
                                <span className="whitespace-nowrap text-xs text-[var(--krakye-muted)] shrink-0">
                                  Sec {cls.section}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--krakye-muted)]">
                            {cls.capacity ? `${cls.capacity} seats` : '—'}
                          </td>

                          <td className="px-4 py-3">
                            {teacher ? (
                              <div className="flex items-center gap-2">
                                {teacher.photoUrl ? (
                                  <NextImage
                                    src={teacher.photoUrl} width={24} height={24} unoptimized={!canOptimizeImage(teacher.photoUrl)}
                                    alt={`${teacher.firstName} ${teacher.lastName}`}
                                    className="w-6 h-6 rounded-full object-cover shrink-0 ring-1 ring-purple-200"
                                  />
                                ) : (
                                  <span className="w-6 h-6 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-bold flex items-center justify-center shrink-0">
                                    {teacher.firstName[0]}
                                    {teacher.lastName[0]}
                                  </span>
                                )}
                                <span className="whitespace-nowrap text-xs font-medium text-gray-700">
                                  {teacher.firstName} {teacher.lastName}
                                </span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEdit(cls);
                                }}
                                className="flex items-center gap-1.5 whitespace-nowrap text-xs text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] transition cursor-pointer"
                              >
                                <User className="w-3.5 h-3.5" />
                                <span>Assign teacher</span>
                              </button>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1 opacity-70 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEdit(cls);
                                }}
                                aria-label={`Edit ${cls.name}`}
                                className="p-1.5 rounded-full text-gray-400 hover:text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteClass(cls);
                                }}
                                aria-label={`Delete ${cls.name}`}
                                className="p-1.5 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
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
      </section>

      {/* New Class Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <School className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  {editingId ? 'Edit Class' : 'New Class'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="gradeLevel" className="block text-xs font-semibold mb-1.5">
                  Grade Level
                </label>
                <StyledSelect
                  id="gradeLevel"
                  value={gradeLevelId}
                  onChange={(e) => handleGradeChange(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                >
                  {grades.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.name}
                    </option>
                  ))}
                </StyledSelect>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--krakye-muted)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sameAsGrade}
                  onChange={(e) => handleSameAsGradeToggle(e.target.checked)}
                  className="h-4 w-4 accent-[var(--krakye-purple)]"
                />
                Same as grade level name
              </label>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="className" className="block text-xs font-semibold mb-1.5">
                    Class Name
                  </label>
                  <input
                    id="className"
                    type="text"
                    required
                    disabled={sameAsGrade}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Primary 1A"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25 disabled:opacity-70"
                  />
                </div>
                <div>
                  <label htmlFor="section" className="block text-xs font-semibold mb-1.5">
                    Section (Optional)
                  </label>
                  <input
                    id="section"
                    type="text"
                    value={section}
                    onChange={(e) => setSection(e.target.value.toUpperCase())}
                    placeholder="e.g. A"
                    className="w-full px-3 py-2.5 text-sm uppercase rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="capacity" className="block text-xs font-semibold mb-1.5">
                    Capacity (Optional)
                  </label>
                  <input
                    id="capacity"
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    placeholder="35"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="teacher" className="block text-xs font-semibold mb-1.5">
                    Homeroom Teacher
                  </label>
                  <StyledSelect
                    id="teacher"
                    value={homeroomTeacherId}
                    onChange={(e) => setHomeroomTeacherId(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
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

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDeleteClass)}
        title={`Delete "${confirmDeleteClass?.name ?? ''}"?`}
        description="This class section will be permanently removed. Classes with linked enrollments, attendance, or assessments cannot be deleted."
        busy={deleting}
        onCancel={() => setConfirmDeleteClass(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      {/* Bulk Generate from Grade Levels Modal */}
      {bulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Generate Classes from Grades
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--krakye-muted)] mb-4 leading-relaxed">
              Creates classes for all <strong>{grades.length}</strong> grade levels in the selected
              academic year. Existing classes will be skipped.
            </p>

            <form onSubmit={handleBulkGenerate} className="space-y-4">
              <div>
                <label htmlFor="bulkSections" className="block text-xs font-semibold mb-1.5">
                  Streams / Sections (Optional)
                </label>
                <input
                  id="bulkSections"
                  type="text"
                  value={bulkSections}
                  onChange={(e) => setBulkSections(e.target.value.toUpperCase())}
                  placeholder="Leave blank for 1 per grade, or e.g. A, B"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/25"
                />
              </div>

              <div>
                <label htmlFor="bulkCapacity" className="block text-xs font-semibold mb-1.5">
                  Default Capacity (Optional)
                </label>
                <input
                  id="bulkCapacity"
                  type="number"
                  min={1}
                  value={bulkCapacity}
                  onChange={(e) => setBulkCapacity(e.target.value)}
                  placeholder="e.g. 35"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkSaving}
                  className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {bulkSaving ? 'Generating...' : 'Generate Classes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subject-Teacher Assignments Modal */}
      {subjectModalClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--krakye-purple)]" />
                <div>
                  <h2 className="text-base font-bold text-[var(--krakye-text)]">
                    Subject Teachers — {subjectModalClass.name}
                  </h2>
                  <p className="text-[11px] text-[var(--krakye-muted)]">
                    Assign which teacher teaches each subject in this class.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubjectModalClass(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {subjects.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)] py-6 text-center">
                No subjects created yet. Add subjects under Academics → Subjects first.
              </p>
            ) : (
              <div className="overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-2xl">
                {subjects.map((subj) => {
                  const currentAssign = getClassAssignments(subjectModalClass._id).find((a) => {
                    const sid = typeof a.subjectId === 'string' ? a.subjectId : a.subjectId._id;
                    return sid === subj._id;
                  });
                  const currentTeacherId = currentAssign
                    ? typeof currentAssign.teacherUserId === 'string'
                      ? currentAssign.teacherUserId
                      : currentAssign.teacherUserId?._id ?? ''
                    : '';

                  return (
                    <div
                      key={subj._id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{subj.name}</p>
                        <p className="text-[10px] font-semibold text-gray-400">{subj.code}</p>
                      </div>
                      <StyledSelect
                        disabled={savingAssignmentSubjectId === subj._id}
                        value={currentTeacherId}
                        onChange={(e) =>
                          void handleAssignSubjectTeacher(
                            subjectModalClass._id,
                            subj._id,
                            e.target.value,
                          )
                        }
                        className="w-48 px-3 py-1.5 text-xs font-medium rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none"
                      >
                        <option value="">Unassigned</option>
                        {teachers.map((t) => (
                          <option key={t.userId} value={t.userId}>
                            {t.firstName} {t.lastName}
                          </option>
                        ))}
                      </StyledSelect>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
