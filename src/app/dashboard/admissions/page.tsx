'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import { ArrowRightLeft, ChevronDown, GraduationCap, LayoutGrid, List, Plus, Search, UserCheck, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  createEnrollment,
  getAcademicYears,
  getClasses,
  getEnrollments,
  getStudents,
  promoteStudents,
  updateEnrollment,
  type AcademicYear,
  type ClassSection,
  type Enrollment,
  type EnrollmentStatus,
  type PromotionDecision,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';

const STATUS_BADGE: Record<EnrollmentStatus, string> = {
  enrolled: 'bg-emerald-50 text-emerald-700',
  pending: 'bg-amber-50 text-amber-700',
  transferred: 'bg-blue-50 text-blue-700',
  withdrawn: 'bg-red-50 text-red-600',
  graduated: 'bg-purple-50 text-[var(--krakye-purple)]',
};

export default function AdmissionsPage() {
  const router = useRouter();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState('');
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EnrollmentStatus>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Enroll modal
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [enrollMode, setEnrollMode] = useState<'single' | 'bulk'>('single');
  const [studentId, setStudentId] = useState('');
  const [singleStudentSearch, setSingleStudentSearch] = useState('');
  const [bulkStudentIds, setBulkStudentIds] = useState<string[]>([]);
  const [bulkSearch, setBulkSearch] = useState('');
  const [classSectionId, setClassSectionId] = useState('');
  const [enrollStatus, setEnrollStatus] = useState<'enrolled' | 'pending'>('enrolled');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit / Transfer modal
  const [editingEnrollment, setEditingEnrollment] = useState<Enrollment | null>(null);
  const [editClassId, setEditClassId] = useState('');
  const [editStatus, setEditStatus] = useState<EnrollmentStatus>('enrolled');
  const [editNotes, setEditNotes] = useState('');
  const [updating, setUpdating] = useState(false);

  // Bulk Promote / Repeat modal
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [promoSourceClassId, setPromoSourceClassId] = useState('');
  const [promoTargetYearId, setPromoTargetYearId] = useState('');
  const [promoTargetClasses, setPromoTargetClasses] = useState<ClassSection[]>([]);
  const [promoDefaultTargetClassId, setPromoDefaultTargetClassId] = useState('');
  const [promoDecisions, setPromoDecisions] = useState<
    Record<string, { action: 'promote' | 'repeat' | 'graduate'; targetClassSectionId: string }>
  >({});
  const [promoting, setPromoting] = useState(false);
  const [promoResult, setPromoResult] = useState<string | null>(null);

  const loadYearData = useCallback(async (yearId: string) => {
    const token = getAccessToken();
    if (!token || !yearId) return;
    try {
      const [classesRes, enrollmentsRes] = await Promise.all([
        getClasses(token, { academicYearId: yearId }),
        getEnrollments(token, { academicYearId: yearId }),
      ]);
      setClasses(classesRes.classes);
      setEnrollments(enrollmentsRes.enrollments);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load admissions data.');
    }
  }, []);

  const loadInitial = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      const [yearsRes, studentsRes] = await Promise.all([
        getAcademicYears(token),
        getStudents(token),
      ]);
      setYears(yearsRes.academicYears);
      setStudents(studentsRes.students);

      const paramYearId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('yearId')
          : null;
      const matched = paramYearId
        ? yearsRes.academicYears.find((y) => y._id === paramYearId)
        : undefined;
      const defaultYear =
        matched ?? yearsRes.academicYears.find((y) => y.isCurrent) ?? yearsRes.academicYears[0];
      if (defaultYear) {
        setSelectedYearId(defaultYear._id);
        await loadYearData(defaultYear._id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load admissions.');
    } finally {
      setLoading(false);
    }
  }, [loadYearData]);

  useEffect(() => {
    void Promise.resolve().then(() => loadInitial());
  }, [loadInitial]);

  async function handleYearChange(yearId: string) {
    setSelectedYearId(yearId);
    setClassFilter('all');
    await loadYearData(yearId);
  }

  const studentById = useMemo(
    () => new Map(students.map((s) => [s._id, s])),
    [students],
  );

  const classById = useMemo(
    () => new Map(classes.map((c) => [c._id, c])),
    [classes],
  );

  const enrolledCountByClass = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of enrollments) {
      if (e.status === 'enrolled') {
        counts.set(e.classSectionId, (counts.get(e.classSectionId) ?? 0) + 1);
      }
    }
    return counts;
  }, [enrollments]);

  const unenrolledStudents = useMemo(() => {
    const activeStudentIds = new Set(
      enrollments
        .filter((e) => e.status === 'enrolled' || e.status === 'pending')
        .map((e) => e.studentId),
    );
    return students.filter((s) => !activeStudentIds.has(s._id));
  }, [students, enrollments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrollments.filter((e) => {
      if (classFilter !== 'all' && e.classSectionId !== classFilter) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (!q) return true;
      const s = studentById.get(e.studentId);
      const cls = classById.get(e.classSectionId);
      const studentName = s
        ? `${s.firstName} ${s.middleName ?? ''} ${s.lastName} ${s.studentNumber}`.toLowerCase()
        : '';
      const className = cls ? `${cls.name} ${cls.section}`.toLowerCase() : '';
      return studentName.includes(q) || className.includes(q);
    });
  }, [enrollments, classFilter, statusFilter, search, studentById, classById]);

  const stats = useMemo(() => {
    let enrolled = 0;
    let pending = 0;
    for (const e of enrollments) {
      if (e.status === 'enrolled') enrolled += 1;
      if (e.status === 'pending') pending += 1;
    }
    return { enrolled, pending, unenrolled: unenrolledStudents.length };
  }, [enrollments, unenrolledStudents]);

  function openEnrollModal() {
    setError(null);
    setStudentId(unenrolledStudents[0]?._id ?? '');
    setSingleStudentSearch('');
    setClassSectionId(classes[0]?._id ?? '');
    setEnrollStatus('enrolled');
    setNotes('');
    setEnrollModalOpen(true);
  }

  function openEditModal(enrollment: Enrollment) {
    setError(null);
    setEditingEnrollment(enrollment);
    setEditClassId(enrollment.classSectionId);
    setEditStatus(enrollment.status);
    setEditNotes(enrollment.notes ?? '');
  }

  async function openPromoteModal() {
    setError(null);
    setPromoResult(null);
    const firstClassId = classes[0]?._id ?? '';
    setPromoSourceClassId(firstClassId);
    const otherYear = years.find((y) => y._id !== selectedYearId) ?? years[0];
    const targetYearId = otherYear?._id ?? selectedYearId;
    setPromoTargetYearId(targetYearId);
    setPromoteModalOpen(true);

    if (targetYearId) {
      const token = getAccessToken();
      if (token) {
        try {
          const res = await getClasses(token, { academicYearId: targetYearId });
          setPromoTargetClasses(res.classes);
          const defTarget = res.classes[0]?._id ?? '';
          setPromoDefaultTargetClassId(defTarget);
          const enrolledInSource = enrollments.filter(
            (e) => e.classSectionId === firstClassId && e.status === 'enrolled',
          );
          const map: Record<
            string,
            { action: 'promote' | 'repeat' | 'graduate'; targetClassSectionId: string }
          > = {};
          for (const e of enrolledInSource) {
            map[e.studentId] = { action: 'promote', targetClassSectionId: defTarget };
          }
          setPromoDecisions(map);
        } catch {
          setPromoTargetClasses([]);
        }
      }
    }
  }

  async function handlePromoTargetYearChange(newTargetYearId: string) {
    setPromoTargetYearId(newTargetYearId);
    const token = getAccessToken();
    if (!token || !newTargetYearId) return;
    try {
      const res = await getClasses(token, { academicYearId: newTargetYearId });
      setPromoTargetClasses(res.classes);
      const defTarget = res.classes[0]?._id ?? '';
      setPromoDefaultTargetClassId(defTarget);
      setPromoDecisions((prev) => {
        const next: typeof prev = {};
        for (const [sid, d] of Object.entries(prev)) {
          next[sid] = { ...d, targetClassSectionId: defTarget };
        }
        return next;
      });
    } catch {
      setPromoTargetClasses([]);
    }
  }

  function handlePromoSourceClassChange(newSourceClassId: string) {
    setPromoSourceClassId(newSourceClassId);
    const enrolledInSource = enrollments.filter(
      (e) => e.classSectionId === newSourceClassId && e.status === 'enrolled',
    );
    const map: Record<
      string,
      { action: 'promote' | 'repeat' | 'graduate'; targetClassSectionId: string }
    > = {};
    for (const e of enrolledInSource) {
      map[e.studentId] = { action: 'promote', targetClassSectionId: promoDefaultTargetClassId };
    }
    setPromoDecisions(map);
  }

  async function handlePromoteSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !selectedYearId || !promoSourceClassId || !promoTargetYearId) return;
    const decisions: PromotionDecision[] = Object.entries(promoDecisions).map(([sid, d]) => ({
      studentId: sid,
      action: d.action,
      ...(d.action !== 'graduate' ? { targetClassSectionId: d.targetClassSectionId } : {}),
    }));
    if (decisions.length === 0) return;

    setPromoting(true);
    setError(null);
    try {
      const res = await promoteStudents(token, {
        sourceAcademicYearId: selectedYearId,
        sourceClassSectionId: promoSourceClassId,
        targetAcademicYearId: promoTargetYearId,
        decisions,
      });
      setPromoteModalOpen(false);
      setPromoResult(
        `Processed: ${res.promoted} promoted, ${res.repeated} repeated, ${res.graduated} graduated${
          res.skipped > 0 ? `, ${res.skipped} skipped` : ''
        }.`,
      );
      await loadYearData(selectedYearId);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to process promotion.');
    } finally {
      setPromoting(false);
    }
  }

  async function handleEnrollSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedYearId || !classSectionId) return;
    if (enrollMode === 'single' && !studentId) return;
    if (enrollMode === 'bulk' && bulkStudentIds.length === 0) return;
    const token = getAccessToken();
    if (!token) return;

    setError(null);
    setSaving(true);
    try {
      if (enrollMode === 'single') {
        await createEnrollment(token, {
          studentId,
          academicYearId: selectedYearId,
          classSectionId,
          status: enrollStatus,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        });
      } else {
        const results = await Promise.allSettled(
          bulkStudentIds.map((sid) =>
            createEnrollment(token, {
              studentId: sid,
              academicYearId: selectedYearId,
              classSectionId,
              status: enrollStatus,
              ...(notes.trim() ? { notes: notes.trim() } : {}),
            }),
          ),
        );
        const succeeded = results.filter((r) => r.status === 'fulfilled').length;
        const failed = results.length - succeeded;
        setPromoResult(
          `Bulk enrollment complete: ${succeeded} enrolled${failed > 0 ? `, ${failed} failed` : ''}.`,
        );
        setBulkStudentIds([]);
        setBulkSearch('');
      }
      setEnrollModalOpen(false);
      await loadYearData(selectedYearId);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to enroll student.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editingEnrollment) return;
    const token = getAccessToken();
    if (!token) return;

    setError(null);
    setUpdating(true);
    try {
      await updateEnrollment(token, editingEnrollment._id, {
        classSectionId: editClassId,
        status: editStatus,
        notes: editNotes.trim(),
      });
      setEditingEnrollment(null);
      await loadYearData(selectedYearId);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update enrollment.');
    } finally {
      setUpdating(false);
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
                <UserCheck className="w-3.5 h-3.5" />
                Admissions &amp; Enrollments
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                {stats.enrolled} Enrolled
              </span>
              {stats.pending > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-300/90 text-amber-950 text-[11px] font-bold">
                  {stats.pending} Pending
                </span>
              )}
              {stats.unenrolled > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
                  {stats.unenrolled} Unenrolled
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Admissions &amp; Enrollments
            </h1>
            <p className="text-sm text-white/80 max-w-xl">
              Place students into classes for each academic year and manage transfers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
            {years.length > 0 && (
              <StyledSelect
                value={selectedYearId}
                onChange={(e) => void handleYearChange(e.target.value)}
                aria-label="Academic Year"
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
              onClick={() => void openPromoteModal()}
              disabled={!selectedYearId || classes.length === 0 || enrollments.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 disabled:opacity-50 text-xs font-semibold transition cursor-pointer"
            >
              <GraduationCap className="w-4 h-4" />
              Promote / Repeat
            </button>
            <button
              type="button"
              onClick={openEnrollModal}
              disabled={!selectedYearId || classes.length === 0 || students.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 disabled:opacity-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Enroll Student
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

      {promoResult && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700 flex items-center justify-between">
          <span>{promoResult}</span>
          <button onClick={() => setPromoResult(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <section className="bg-[var(--krakye-surface)] rounded-3xl p-5 sm:p-6 border border-[var(--krakye-border)]/70 shadow-sm space-y-4">
        {/* Lifecycle Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--krakye-border)]/70 pb-3">
          {(
            [
              { id: 'all', label: 'All Enrollments', count: enrollments.length },
              {
                id: 'enrolled',
                label: 'Active',
                count: enrollments.filter((e) => e.status === 'enrolled').length,
              },
              {
                id: 'pending',
                label: 'Pending',
                count: enrollments.filter((e) => e.status === 'pending').length,
              },
              {
                id: 'transferred',
                label: 'Transfers',
                count: enrollments.filter((e) => e.status === 'transferred').length,
              },
              {
                id: 'withdrawn',
                label: 'Withdrawals',
                count: enrollments.filter((e) => e.status === 'withdrawn').length,
              },
              {
                id: 'graduated',
                label: 'Graduated',
                count: enrollments.filter((e) => e.status === 'graduated').length,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusFilter(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                statusFilter === t.id
                  ? 'bg-[var(--krakye-purple)] text-white shadow-xs'
                  : 'bg-[var(--krakye-bg)]/60 text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-px rounded-full text-[10px] ${
                  statusFilter === t.id ? 'bg-white/20 text-white' : 'bg-white text-gray-500'
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[var(--krakye-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name, ID, or class..."
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-bg)]/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StyledSelect
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter by class"
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-surface)] text-[var(--krakye-text)]"
            >
              <option value="all">All Classes</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                  {c.section && c.section.toUpperCase() !== c.name.toUpperCase()
                    ? ` (${c.section})`
                    : ''}
                </option>
              ))}
            </StyledSelect>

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
        </div>

        {loading ? (
          <p className="text-xs text-[var(--krakye-muted)]">Loading enrollments...</p>
        ) : !selectedYearId ? (
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <UserCheck className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">No Academic Year</p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              Create an Academic Year and Classes under Academics first.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 text-center rounded-2xl bg-[var(--krakye-bg)]/50 border border-dashed border-[var(--krakye-border)]">
            <Users className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              {enrollments.length === 0 ? 'No enrollments for this year yet' : 'No matching enrollments'}
            </p>
            <p className="text-xs text-[var(--krakye-muted)] mt-1">
              {enrollments.length === 0
                ? 'Click "Enroll Student" to place a student into a class.'
                : 'Try adjusting your search or filters.'}
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filtered.map((enrollment) => {
              const student = studentById.get(enrollment.studentId);
              const cls = classById.get(enrollment.classSectionId);
              const initials = student
                ? `${student.firstName[0] ?? ''}${student.lastName[0] ?? ''}`.toUpperCase()
                : '?';

              return (
                <div
                  key={enrollment._id}
                  onClick={() => router.push(`/dashboard/people/students/${enrollment.studentId}`)}
                  className="rounded-2xl bg-[#F7F5FC] border border-purple-100/80 hover:border-[var(--krakye-purple)]/50 hover:shadow-md p-3.5 transition-all duration-200 cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden border-2 border-[var(--krakye-purple)]/40 shadow-xs">
                      {student?.photoUrl ? (
                        <NextImage
                          src={student.photoUrl} width={44} height={44} unoptimized={!canOptimizeImage(student.photoUrl)}
                          alt={`${student.firstName} ${student.lastName}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/people/students/${enrollment.studentId}`}
                        className="text-sm font-bold text-gray-900 hover:text-[var(--krakye-purple)] truncate block transition"
                      >
                        {student ? `${student.firstName} ${student.lastName}` : 'Unknown Student'}
                      </Link>
                      <p className="text-[11px] text-gray-500 truncate capitalize">
                        {cls ? cls.name : 'Unknown Class'} · {enrollment.status}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditModal(enrollment);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white border border-purple-200/80 hover:border-[var(--krakye-purple)] text-[11px] font-semibold text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] transition cursor-pointer shrink-0"
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                    Manage
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          /* List View */
          <div className="rounded-2xl border border-gray-200/70 overflow-hidden divide-y divide-gray-100">
            <div className="hidden sm:grid grid-cols-[2.5rem_1.5fr_1fr_1fr_7rem_7rem] items-center gap-3 px-4 py-2.5 bg-gray-50/90 text-[11px] font-semibold text-gray-400 uppercase tracking-wide">
              <span>#</span>
              <span>Student</span>
              <span>Student ID</span>
              <span>Class</span>
              <span>Status</span>
              <span className="text-right">Action</span>
            </div>

            {filtered.map((enrollment, idx) => {
              const student = studentById.get(enrollment.studentId);
              const cls = classById.get(enrollment.classSectionId);
              const initials = student
                ? `${student.firstName[0] ?? ''}${student.lastName[0] ?? ''}`.toUpperCase()
                : '?';

              return (
                <div
                  key={enrollment._id}
                  className="group grid grid-cols-1 sm:grid-cols-[2.5rem_1.5fr_1fr_1fr_7rem_7rem] items-center gap-3 px-4 py-3 bg-white hover:bg-[var(--krakye-tint)]/35 transition-colors"
                >
                  <span className="hidden sm:flex w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-[11px] font-bold items-center justify-center">
                    {idx + 1}
                  </span>

                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-bold flex items-center justify-center shrink-0 overflow-hidden">
                      {student?.photoUrl ? (
                        <NextImage
                          src={student.photoUrl} width={32} height={32} unoptimized={!canOptimizeImage(student.photoUrl)}
                          alt={`${student.firstName} ${student.lastName}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                    </div>
                    <Link
                      href={`/dashboard/people/students/${enrollment.studentId}`}
                      className="text-sm font-medium text-gray-800 hover:text-[var(--krakye-purple)] truncate transition"
                    >
                      {student ? `${student.firstName} ${student.lastName}` : 'Unknown Student'}
                    </Link>
                  </div>

                  <span className="text-xs font-mono text-[var(--krakye-muted)]">
                    {student?.studentNumber ?? '—'}
                  </span>

                  <span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-[10px] font-semibold">
                      {cls ? cls.name : 'Unknown'}
                    </span>
                  </span>

                  <span>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${STATUS_BADGE[enrollment.status]}`}
                    >
                      {enrollment.status}
                    </span>
                  </span>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => openEditModal(enrollment)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-gray-200 hover:border-[var(--krakye-purple)] text-[11px] font-semibold text-gray-700 hover:text-[var(--krakye-purple)] transition cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      Manage
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Enroll Student Modal */}
      {enrollModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">Enroll Student</h2>
              </div>
              <button
                type="button"
                onClick={() => setEnrollModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {unenrolledStudents.length === 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                All students in your directory are already enrolled or pending for this academic
                year.
              </p>
            ) : (
              <form onSubmit={handleEnrollSubmit} className="space-y-4">
                {/* Single vs Bulk Mode Switcher */}
                <div className="inline-flex p-1 rounded-xl bg-gray-100 border border-gray-200/70 w-full">
                  <button
                    type="button"
                    onClick={() => setEnrollMode('single')}
                    className={`flex-1 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      enrollMode === 'single'
                        ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    Single Student
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnrollMode('bulk')}
                    className={`flex-1 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      enrollMode === 'bulk'
                        ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    Bulk Enroll ({unenrolledStudents.length} available)
                  </button>
                </div>

                <div>
                  <label htmlFor="enrollClass" className="block text-xs font-semibold mb-1.5">
                    Class
                  </label>
                  <StyledSelect
                    id="enrollClass"
                    required
                    value={classSectionId}
                    onChange={(e) => {
                      setClassSectionId(e.target.value);
                      setStudentId('');
                      setBulkStudentIds([]);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  >
                    <option value="">Select class...</option>
                    {classes.map((c) => {
                      const count = enrolledCountByClass.get(c._id) ?? 0;
                      const cap = c.capacity ? ` (${count}/${c.capacity})` : ` (${count})`;
                      return (
                        <option key={c._id} value={c._id}>
                          {c.name}{cap}
                        </option>
                      );
                    })}
                  </StyledSelect>
                </div>

                {enrollMode === 'single' ? (
                  <div>
                    <label htmlFor="enrollStudent" className="block text-xs font-semibold mb-1.5">
                      Student
                    </label>
                    <input
                      type="search"
                      value={singleStudentSearch}
                      onChange={(e) => setSingleStudentSearch(e.target.value)}
                      disabled={!classSectionId}
                      placeholder="Search unenrolled students..."
                      className="w-full mb-2 px-3.5 py-2 text-sm rounded-xl border border-[var(--krakye-border)] bg-white disabled:opacity-60"
                    />
                    <StyledSelect
                      id="enrollStudent"
                      required
                      disabled={!classSectionId}
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none disabled:opacity-60"
                    >
                      <option value="">{classSectionId ? 'Select student...' : 'Select class first...'}</option>
                      {unenrolledStudents.filter((s) =>
                        `${s.firstName} ${s.lastName} ${s.studentNumber}`
                          .toLowerCase()
                          .includes(singleStudentSearch.trim().toLowerCase()),
                      ).map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.firstName} {s.lastName} ({s.studentNumber})
                        </option>
                      ))}
                    </StyledSelect>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold">
                        Select Students ({bulkStudentIds.length} selected)
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const filteredIds = unenrolledStudents
                            .filter((s) =>
                              `${s.firstName} ${s.lastName} ${s.studentNumber}`
                                .toLowerCase()
                                .includes(bulkSearch.trim().toLowerCase()),
                            )
                            .map((s) => s._id);
                          const allSelected =
                            filteredIds.length > 0 &&
                            filteredIds.every((id) => bulkStudentIds.includes(id));
                          setBulkStudentIds(allSelected ? [] : filteredIds);
                        }}
                        className="text-[11px] font-semibold text-[var(--krakye-purple)] hover:underline cursor-pointer"
                      >
                        Toggle All
                      </button>
                    </div>
                    <input
                      type="text"
                      value={bulkSearch}
                      onChange={(e) => setBulkSearch(e.target.value)}
                      placeholder="Filter unenrolled students..."
                      className="w-full px-3 py-1.5 text-xs rounded-xl border border-[var(--krakye-border)] bg-white"
                    />
                    <div className="max-h-40 overflow-y-auto rounded-xl border border-[var(--krakye-border)] divide-y divide-gray-100 bg-white">
                      {unenrolledStudents
                        .filter((s) =>
                          `${s.firstName} ${s.lastName} ${s.studentNumber}`
                            .toLowerCase()
                            .includes(bulkSearch.trim().toLowerCase()),
                        )
                        .map((s) => {
                          const checked = bulkStudentIds.includes(s._id);
                          return (
                            <label
                              key={s._id}
                              className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-[var(--krakye-tint)]/35 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setBulkStudentIds((prev) =>
                                    e.target.checked
                                      ? [...prev, s._id]
                                      : prev.filter((id) => id !== s._id),
                                  );
                                }}
                              />
                              <span className="font-medium text-gray-800 truncate">
                                {s.firstName} {s.lastName}
                              </span>
                              <span className="text-[10px] font-mono text-gray-400 ml-auto">
                                {s.studentNumber}
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="enrollStatus" className="block text-xs font-semibold mb-1.5">
                    Admission Status
                  </label>
                  <StyledSelect
                    id="enrollStatus"
                    value={enrollStatus}
                    onChange={(e) => setEnrollStatus(e.target.value as 'enrolled' | 'pending')}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  >
                    <option value="enrolled">Enrolled (Active immediately)</option>
                    <option value="pending">Pending Review</option>
                  </StyledSelect>
                </div>

                <div>
                  <label htmlFor="enrollNotes" className="block text-xs font-semibold mb-1.5">
                    Notes (Optional)
                  </label>
                  <textarea
                    id="enrollNotes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Admission or placement notes..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEnrollModalOpen(false)}
                    className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    {saving
                      ? 'Enrolling...'
                      : enrollMode === 'bulk'
                        ? `Enroll ${bulkStudentIds.length} Student${bulkStudentIds.length === 1 ? '' : 's'}`
                        : 'Enroll Student'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Transfer / Update Enrollment Modal */}
      {editingEnrollment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Manage Enrollment
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingEnrollment(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 mb-4">
              {(
                [
                  { status: 'enrolled', label: 'Activate / Approve', cls: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' },
                  { status: 'transferred', label: 'Transfer Out', cls: 'bg-blue-50 text-blue-700 hover:bg-blue-100' },
                  { status: 'withdrawn', label: 'Withdraw', cls: 'bg-red-50 text-red-700 hover:bg-red-100' },
                  { status: 'graduated', label: 'Graduate', cls: 'bg-purple-50 text-[var(--krakye-purple)] hover:bg-purple-100' },
                ] as const
              ).map((qa) => (
                <button
                  key={qa.status}
                  type="button"
                  onClick={() => setEditStatus(qa.status)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                    editStatus === qa.status ? 'ring-2 ring-[var(--krakye-purple)] ' : ''
                  }${qa.cls}`}
                >
                  {qa.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleUpdateSubmit} className="space-y-4">
              <div>
                <label htmlFor="editClassId" className="block text-xs font-semibold mb-1.5">
                  Class
                </label>
                <StyledSelect
                  id="editClassId"
                  required
                  value={editClassId}
                  onChange={(e) => setEditClassId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                >
                  {classes.map((c) => {
                    const count = enrolledCountByClass.get(c._id) ?? 0;
                    const cap = c.capacity ? ` (${count}/${c.capacity})` : ` (${count})`;
                    return (
                      <option key={c._id} value={c._id}>
                        {c.name}
                        {cap}
                      </option>
                    );
                  })}
                </StyledSelect>
              </div>

              <div>
                <label htmlFor="editEnrollStatus" className="block text-xs font-semibold mb-1.5">
                  Status
                </label>
                <StyledSelect
                  id="editEnrollStatus"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as EnrollmentStatus)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                >
                  <option value="enrolled">Enrolled</option>
                  <option value="pending">Pending</option>
                  <option value="transferred">Transferred</option>
                  <option value="withdrawn">Withdrawn</option>
                  <option value="graduated">Graduated</option>
                </StyledSelect>
              </div>

              <div>
                <label htmlFor="editEnrollNotes" className="block text-xs font-semibold mb-1.5">
                  Notes
                </label>
                <textarea
                  id="editEnrollNotes"
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional reason for transfer or status change..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[var(--krakye-border)] bg-[var(--krakye-tint)]/40 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEnrollment(null)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {updating ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Promote / Repeat / Graduate Modal */}
      {promoteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl bg-[var(--krakye-surface)] rounded-3xl p-6 shadow-xl border border-purple-100 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[var(--krakye-purple)]" />
                <h2 className="text-base font-bold text-[var(--krakye-text)]">
                  Promote, Repeat or Graduate Class
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPromoteModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePromoteSubmit} className="flex-1 flex flex-col min-h-0 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Source Class</label>
                  <StyledSelect
                    value={promoSourceClassId}
                    onChange={(e) => handlePromoSourceClassChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-[var(--krakye-border)] bg-gray-50"
                  >
                    {classes.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </StyledSelect>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Target Academic Year</label>
                  <StyledSelect
                    value={promoTargetYearId}
                    onChange={(e) => void handlePromoTargetYearChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-[var(--krakye-border)] bg-gray-50"
                  >
                    {years.map((y) => (
                      <option key={y._id} value={y._id}>
                        {y.name}
                      </option>
                    ))}
                  </StyledSelect>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Default Target Class</label>
                  <StyledSelect
                    value={promoDefaultTargetClassId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPromoDefaultTargetClassId(val);
                      setPromoDecisions((prev) => {
                        const next: typeof prev = {};
                        for (const [sid, d] of Object.entries(prev)) {
                          next[sid] = { ...d, targetClassSectionId: val };
                        }
                        return next;
                      });
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-[var(--krakye-border)] bg-gray-50"
                  >
                    {promoTargetClasses.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </StyledSelect>
                </div>
              </div>

              {Object.keys(promoDecisions).length === 0 ? (
                <p className="text-xs text-[var(--krakye-muted)] py-8 text-center">
                  No actively enrolled students in the selected source class.
                </p>
              ) : (
                <div className="overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-2xl">
                  {Object.entries(promoDecisions).map(([sid, decision]) => {
                    const st = studentById.get(sid);
                    return (
                      <div
                        key={sid}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-gray-800 truncate">
                            {st ? `${st.firstName} ${st.lastName}` : sid}
                          </p>
                          <p className="text-[10px] font-mono text-gray-400">
                            {st?.studentNumber ?? ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex gap-1 p-0.5 rounded-lg bg-gray-100">
                            {(['promote', 'repeat', 'graduate'] as const).map((act) => (
                              <button
                                key={act}
                                type="button"
                                onClick={() =>
                                  setPromoDecisions((prev) => ({
                                    ...prev,
                                    [sid]: { ...prev[sid], action: act },
                                  }))
                                }
                                className={`px-2 py-1 rounded-full text-[10px] font-semibold capitalize transition cursor-pointer ${
                                  decision.action === act
                                    ? 'bg-white text-[var(--krakye-purple)] shadow-2xs'
                                    : 'text-gray-500'
                                }`}
                              >
                                {act}
                              </button>
                            ))}
                          </div>

                          {decision.action !== 'graduate' && (
                            <StyledSelect
                              value={decision.targetClassSectionId}
                              onChange={(e) =>
                                setPromoDecisions((prev) => ({
                                  ...prev,
                                  [sid]: { ...prev[sid], targetClassSectionId: e.target.value },
                                }))
                              }
                              className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-gray-200 bg-gray-50"
                            >
                              {promoTargetClasses.map((c) => (
                                <option key={c._id} value={c._id}>
                                  {c.name}
                                </option>
                              ))}
                            </StyledSelect>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPromoteModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={promoting || Object.keys(promoDecisions).length === 0}
                  className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {promoting ? 'Processing...' : 'Apply Decisions'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
