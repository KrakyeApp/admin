'use client';

import {
  ArrowLeft,
  Award,
  BookMarked,
  Building2,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  Pencil,
  Plus,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { DatePicker } from '@/components/date-picker';
import {
  ApiClientError,
  deleteStudent,
  getAcademicYears,
  getClasses,
  getClubMemberships,
  getDocuments,
  getEnrollments,
  getHostelAllocations,
  getInvoices,
  getLibraryLoans,
  getMembers,
  getPerformanceAnalytics,
  getShopOrders,
  getStudentAttendance,
  getStudentReportCard,
  getStudents,
  getTerms,
  linkStudentGuardian,
  updateStudent,
  type AcademicYear,
  type AttendanceSummary,
  type ClassSection,
  type ClubMembership,
  type DocumentRecord,
  type Enrollment,
  type GuardianRelationship,
  type HostelAllocation,
  type Invoice,
  type LibraryLoan,
  type PerformanceAnalyticsResponse,
  type ReportCardSubjectGroup,
  type SchoolMember,
  type ShopOrder,
  type Student,
  type StudentAttendanceRecord,
  type StudentStatus,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type ProfileTab =
  | 'overview'
  | 'guardians'
  | 'history'
  | 'attendance'
  | 'academics'
  | 'financials'
  | 'campus'
  | 'settings';

const STATUS_BADGE: Record<StudentStatus, string> = {
  applicant: 'bg-blue-50 text-blue-700',
  active: 'bg-emerald-50 text-emerald-700',
  inactive: 'bg-gray-100 text-gray-600',
  graduated: 'bg-purple-50 text-[var(--krakye-purple)]',
  transferred: 'bg-amber-50 text-amber-700',
};

const ENROLLMENT_STATUS_BADGE: Record<string, string> = {
  enrolled: 'bg-emerald-50 text-emerald-700',
  pending: 'bg-amber-50 text-amber-700',
  promoted: 'bg-blue-50 text-blue-700',
  repeated: 'bg-orange-50 text-orange-700',
  graduated: 'bg-purple-50 text-[var(--krakye-purple)]',
  transferred: 'bg-indigo-50 text-indigo-700',
  withdrawn: 'bg-rose-50 text-rose-700',
};

const ATTENDANCE_BADGE: Record<string, string> = {
  present: 'bg-emerald-50 text-emerald-700',
  late: 'bg-amber-50 text-amber-700',
  absent: 'bg-rose-50 text-rose-700',
  excused: 'bg-blue-50 text-blue-700',
};

function formatDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function StudentProfilePage() {
  const params = useParams<{ studentId: string }>();
  const router = useRouter();
  const studentId = params?.studentId ?? '';

  const [tab, setTab] = useState<ProfileTab>('overview');
  const [student, setStudent] = useState<Student | null>(null);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [teachers, setTeachers] = useState<SchoolMember[]>([]);
  const [parents, setParents] = useState<SchoolMember[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<
    (AttendanceSummary & { attendanceRate: number }) | null
  >(null);
  const [attendanceRecords, setAttendanceRecords] = useState<StudentAttendanceRecord[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [libraryLoans, setLibraryLoans] = useState<LibraryLoan[]>([]);
  const [clubMemberships, setClubMemberships] = useState<ClubMembership[]>([]);
  const [hostelAllocations, setHostelAllocations] = useState<HostelAllocation[]>([]);
  const [performance, setPerformance] = useState<PerformanceAnalyticsResponse | null>(null);
  const [studentDocs, setStudentDocs] = useState<DocumentRecord[]>([]);
  const [shopOrders, setShopOrders] = useState<ShopOrder[]>([]);

  // Academics / Report Card state
  const [rcTermId, setRcTermId] = useState('');
  const [rcSubjects, setRcSubjects] = useState<ReportCardSubjectGroup[]>([]);
  const [loadingRc, setLoadingRc] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Edit Personal Info state
  const [editingInfo, setEditingInfo] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other' | ''>('');
  const [savingInfo, setSavingInfo] = useState(false);

  // Link Guardian state
  const [showLinkGuardian, setShowLinkGuardian] = useState(false);
  const [guardianUserId, setGuardianUserId] = useState('');
  const [guardianRel, setGuardianRel] = useState<GuardianRelationship>('mother');
  const [guardianPrimary, setGuardianPrimary] = useState(true);
  const [linkingGuardian, setLinkingGuardian] = useState(false);

  // Settings / Delete state
  const [savingStatus, setSavingStatus] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadProfile = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !studentId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [
        studentsRes,
        yearsRes,
        termsRes,
        classesRes,
        teachersRes,
        parentsRes,
        enrollRes,
      ] = await Promise.all([
        getStudents(token),
        getAcademicYears(token),
        getTerms(token),
        getClasses(token),
        getMembers(token, 'teacher'),
        getMembers(token, 'parent'),
        getEnrollments(token, { studentId }),
      ]);

      const found = studentsRes.students.find((s) => s._id === studentId) ?? null;
      setStudent(found);
      setYears(yearsRes.academicYears);
      setTerms(termsRes.terms);
      setClasses(classesRes.classes);
      setTeachers(teachersRes.members);
      setParents(parentsRes.members);
      setEnrollments(enrollRes.enrollments);

      if (found) {
        setFirstName(found.firstName);
        setMiddleName(found.middleName ?? '');
        setLastName(found.lastName);
        setDateOfBirth(found.dateOfBirth ? found.dateOfBirth.slice(0, 10) : '');
        setGender(found.gender ?? '');
      }

      const defaultTerm = termsRes.terms.find((t) => t.isCurrent) ?? termsRes.terms[0];
      if (defaultTerm && !rcTermId) {
        setRcTermId(defaultTerm._id);
      }

      // Optional module data (attendance, fees, library, clubs, hostels, performance, documents, shop)
      const [attRes, invRes, libRes, clubRes, hostelRes, perfRes, docRes, shopRes] =
        await Promise.allSettled([
          getStudentAttendance(token, studentId),
          getInvoices(token, { studentId }),
          getLibraryLoans(token, { studentId }),
          getClubMemberships(token, { studentId }),
          getHostelAllocations(token, { studentId }),
          getPerformanceAnalytics(token, { studentId }),
          getDocuments(token, { ownerType: 'student', ownerId: studentId }),
          getShopOrders(token, studentId),
        ]);
      if (attRes.status === 'fulfilled') {
        setAttendanceSummary(attRes.value.summary);
        setAttendanceRecords(attRes.value.records);
      }
      if (invRes.status === 'fulfilled') {
        setInvoices(invRes.value.invoices);
      }
      if (libRes.status === 'fulfilled') {
        setLibraryLoans(libRes.value.loans);
      }
      if (clubRes.status === 'fulfilled') {
        setClubMemberships(clubRes.value.memberships);
      }
      if (hostelRes.status === 'fulfilled') {
        setHostelAllocations(hostelRes.value.allocations);
      }
      if (perfRes.status === 'fulfilled') {
        setPerformance(perfRes.value);
      }
      if (docRes.status === 'fulfilled') {
        setStudentDocs(docRes.value.documents);
      }
      if (shopRes.status === 'fulfilled') {
        setShopOrders(shopRes.value.orders);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load student profile');
    } finally {
      setLoading(false);
    }
  }, [studentId, rcTermId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadProfile());
  }, [loadProfile]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !studentId || !rcTermId) return;
    Promise.resolve().then(() => {
      setLoadingRc(true);
      getStudentReportCard(token, studentId, rcTermId)
        .then((res) => setRcSubjects(res.subjects))
        .catch(() => setRcSubjects([]))
        .finally(() => setLoadingRc(false));
    });
  }, [studentId, rcTermId]);

  const yearById = useMemo(() => new Map(years.map((y) => [y._id, y])), [years]);
  const classById = useMemo(() => new Map(classes.map((c) => [c._id, c])), [classes]);
  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.userId, t])), [teachers]);
  const parentById = useMemo(() => new Map(parents.map((p) => [p.userId, p])), [parents]);

  const currentYear = useMemo(
    () => years.find((y) => y.isCurrent) ?? years[0] ?? null,
    [years],
  );
  const currentTerm = useMemo(
    () => terms.find((t) => t.isCurrent) ?? terms[0] ?? null,
    [terms],
  );

  const currentEnrollment = useMemo(() => {
    if (currentYear) {
      const match = enrollments.find(
        (e) => e.academicYearId === currentYear._id && e.status === 'enrolled',
      );
      if (match) return match;
    }
    return enrollments.find((e) => e.status === 'enrolled') ?? enrollments[0] ?? null;
  }, [enrollments, currentYear]);

  const currentClass = currentEnrollment ? classById.get(currentEnrollment.classSectionId) : undefined;
  const classTeacher = currentClass?.homeroomTeacherId
    ? teacherById.get(currentClass.homeroomTeacherId)
    : undefined;

  const sortedEnrollments = useMemo(() => {
    return [...enrollments].sort((a, b) => {
      const ya = yearById.get(a.academicYearId)?.startDate ?? '';
      const yb = yearById.get(b.academicYearId)?.startDate ?? '';
      return yb.localeCompare(ya);
    });
  }, [enrollments, yearById]);

  const financialTotals = useMemo(() => {
    let billed = 0;
    let paid = 0;
    let balance = 0;
    let currency = 'GHS';
    for (const inv of invoices) {
      billed += inv.totalAmount;
      paid += inv.paidAmount;
      balance += inv.balance;
      if (inv.currency) currency = inv.currency;
    }
    return { billed, paid, balance, currency };
  }, [invoices]);

  const availableParents = useMemo(() => {
    const linked = new Set(student?.guardians.map((g) => g.userId) ?? []);
    return parents.filter((p) => !linked.has(p.userId));
  }, [parents, student]);

  async function handleSaveInfo(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !student) return;
    setSavingInfo(true);
    setError(null);
    setNotice(null);
    try {
      const { student: updated } = await updateStudent(token, student._id, {
        firstName: firstName.trim(),
        middleName: middleName.trim() || null,
        lastName: lastName.trim(),
        dateOfBirth: dateOfBirth || null,
        gender: gender || null,
      });
      setStudent(updated);
      setEditingInfo(false);
      setNotice('Personal information updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update student');
    } finally {
      setSavingInfo(false);
    }
  }

  async function handleLinkGuardian(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !student || !guardianUserId) return;
    setLinkingGuardian(true);
    setError(null);
    setNotice(null);
    try {
      const { student: updated } = await linkStudentGuardian(token, student._id, {
        userId: guardianUserId,
        relationship: guardianRel,
        isPrimary: guardianPrimary,
      });
      setStudent(updated);
      setGuardianUserId('');
      setShowLinkGuardian(false);
      setNotice('Guardian linked to student.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to link guardian');
    } finally {
      setLinkingGuardian(false);
    }
  }

  async function handleStatusChange(nextStatus: StudentStatus) {
    const token = getAccessToken();
    if (!token || !student) return;
    setSavingStatus(true);
    setError(null);
    setNotice(null);
    try {
      const { student: updated } = await updateStudent(token, student._id, { status: nextStatus });
      setStudent(updated);
      setNotice(`Student status updated to ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update status');
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleDeleteStudent() {
    const token = getAccessToken();
    if (!token || !student) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteStudent(token, student._id);
      router.push('/dashboard/people/students');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete student');
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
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

  if (!student) {
    return (
      <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-8 text-center space-y-4">
        <p className="text-sm text-red-600">{error ?? 'Student not found.'}</p>
        <Link
          href="/dashboard/people/students"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Students
        </Link>
      </div>
    );
  }

  const fullName = `${student.firstName} ${student.middleName ? `${student.middleName} ` : ''}${student.lastName}`;
  const initials = `${student.firstName[0] ?? ''}${student.lastName[0] ?? ''}`.toUpperCase();

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-[var(--krakye-muted)]">
          <Link
            href="/dashboard/people/students"
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--krakye-purple)] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Students
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--krakye-text)]">{fullName}</span>
        </div>

        <button
          type="button"
          onClick={() => setTab('settings')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--krakye-border)] bg-white text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 transition cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-[var(--krakye-purple)]" />
          Administration
        </button>
      </div>

      {/* Permanent Identity Hero Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white p-6 sm:p-8 shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {student.photoUrl ? (
              <img
                src={student.photoUrl}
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
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-mono font-semibold text-white">
                  {student.studentNumber}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${STATUS_BADGE[student.status]}`}
                >
                  {student.status}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{fullName}</h1>

              <div className="flex items-center gap-3 flex-wrap text-xs text-purple-100/90">
                {currentClass && (
                  <Link
                    href={`/dashboard/academics-setup/classes/${currentClass._id}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 transition font-semibold"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    {currentClass.name}
                  </Link>
                )}
                {currentYear && <span>{currentYear.name}</span>}
                {currentTerm && <span>· {currentTerm.name}</span>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 bg-white/10 backdrop-blur-xs rounded-2xl p-4 border border-white/15 text-xs min-w-[240px]">
            <div>
              <p className="text-purple-200 text-[11px]">Class Teacher</p>
              <p className="font-semibold text-white mt-0.5 truncate">
                {classTeacher ? `${classTeacher.firstName} ${classTeacher.lastName}` : '—'}
              </p>
            </div>
            <div>
              <p className="text-purple-200 text-[11px]">Primary Guardian</p>
              <p className="font-semibold text-white mt-0.5 truncate">
                {(() => {
                  const g =
                    student.guardians.find((x) => x.isPrimary) ?? student.guardians[0];
                  const p = g ? parentById.get(g.userId) : undefined;
                  return p ? `${p.firstName} ${p.lastName}` : '—';
                })()}
              </p>
            </div>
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

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Current Class</p>
          <p className="text-xl font-bold text-[var(--krakye-text)] mt-1 truncate">
            {currentClass?.name ?? 'Unassigned'}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {enrollments.length} enrollment record{enrollments.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Attendance</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {attendanceSummary && attendanceSummary.total > 0
              ? `${attendanceSummary.attendanceRate}%`
              : '—'}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {attendanceSummary
              ? `${attendanceSummary.present + attendanceSummary.late} / ${attendanceSummary.total} days`
              : 'No attendance data'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Guardians</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {student.guardians.length}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">Linked family contacts</p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Fee Balance</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {financialTotals.currency} {financialTotals.balance.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            {invoices.length} invoice{invoices.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--krakye-border)] pb-3">
        {(
          [
            { id: 'overview', label: 'Personal Info' },
            { id: 'guardians', label: `Guardians (${student.guardians.length})` },
            { id: 'history', label: `Academic Journey (${enrollments.length})` },
            { id: 'attendance', label: 'Attendance' },
            { id: 'academics', label: 'Academics' },
            { id: 'financials', label: `Financials (${invoices.length})` },
            { id: 'campus', label: 'Campus Life' },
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

      {/* TAB: PERSONAL INFO */}
      {tab === 'overview' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">
                Personal Information
              </h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Permanent identity details preserved across all academic years.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingInfo((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 cursor-pointer"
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
                  Middle Name
                </label>
                <input
                  type="text"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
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
                  Date of Birth
                </label>
                <DatePicker value={dateOfBirth} onChange={setDateOfBirth} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Gender
                </label>
                <select
                  value={gender}
                  onChange={(e) =>
                    setGender(e.target.value as 'male' | 'female' | 'other' | '')
                  }
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Not specified</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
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
                <p className="text-[11px] text-[var(--krakye-muted)]">Student ID</p>
                <p className="font-mono font-semibold text-[var(--krakye-text)] mt-0.5">
                  {student.studentNumber}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
                <p className="text-[11px] text-[var(--krakye-muted)]">Full Name</p>
                <p className="font-semibold text-[var(--krakye-text)] mt-0.5">{fullName}</p>
              </div>
              <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
                <p className="text-[11px] text-[var(--krakye-muted)]">Date of Birth</p>
                <p className="font-semibold text-[var(--krakye-text)] mt-0.5">
                  {formatDate(student.dateOfBirth)}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
                <p className="text-[11px] text-[var(--krakye-muted)]">Gender</p>
                <p className="font-semibold text-[var(--krakye-text)] mt-0.5 capitalize">
                  {student.gender ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
                <p className="text-[11px] text-[var(--krakye-muted)]">Status</p>
                <p className="font-semibold text-[var(--krakye-text)] mt-0.5 capitalize">
                  {student.status}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: GUARDIANS */}
      {tab === 'guardians' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">
                Guardian Information
              </h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Guardians are shared parent accounts that can be linked across siblings.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLinkGuardian((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showLinkGuardian ? 'Close' : 'Link Guardian'}
            </button>
          </div>

          {showLinkGuardian && (
            <form
              onSubmit={handleLinkGuardian}
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Parent Account
                </label>
                <select
                  required
                  value={guardianUserId}
                  onChange={(e) => setGuardianUserId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Choose parent...</option>
                  {availableParents.map((p) => (
                    <option key={p.userId} value={p.userId}>
                      {p.firstName} {p.lastName} ({p.email})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Relationship
                </label>
                <select
                  value={guardianRel}
                  onChange={(e) => setGuardianRel(e.target.value as GuardianRelationship)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="mother">Mother</option>
                  <option value="father">Father</option>
                  <option value="guardian">Guardian</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs text-[var(--krakye-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guardianPrimary}
                    onChange={(e) => setGuardianPrimary(e.target.checked)}
                  />
                  Primary
                </label>
                <button
                  type="submit"
                  disabled={linkingGuardian || !guardianUserId}
                  className="px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {linkingGuardian ? 'Linking...' : 'Link'}
                </button>
              </div>
            </form>
          )}

          {student.guardians.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No guardians linked yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {student.guardians.map((g) => {
                const p = parentById.get(g.userId);
                return (
                  <div
                    key={g.userId}
                    className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-bold flex items-center justify-center shrink-0">
                        {p ? `${p.firstName[0]}${p.lastName[0]}` : <User className="w-4 h-4" />}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/dashboard/people/parents/${g.userId}`}
                            className="text-sm font-bold text-[var(--krakye-text)] hover:text-[var(--krakye-purple)] truncate transition"
                          >
                            {p ? `${p.firstName} ${p.lastName}` : g.userId}
                          </Link>
                          {g.isPrimary && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-[var(--krakye-purple)] text-[10px] font-semibold">
                              <ShieldCheck className="w-3 h-3" /> Primary
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--krakye-muted)] capitalize mt-0.5">
                          {g.relationship}
                          {p?.phone ? ` · ${p.phone}` : ''}
                        </p>
                        {p?.email && (
                          <p className="text-xs text-[var(--krakye-muted)] truncate">{p.email}</p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: ACADEMIC JOURNEY */}
      {tab === 'history' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[var(--krakye-text)]">Academic Journey</h2>
            <p className="text-xs text-[var(--krakye-muted)]">
              Class placements and promotion outcomes across academic years.
            </p>
          </div>

          {sortedEnrollments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--krakye-border)] p-8 text-center text-xs text-[var(--krakye-muted)]">
              No enrollment history recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {sortedEnrollments.map((enr) => {
                const yr = yearById.get(enr.academicYearId);
                const cls = classById.get(enr.classSectionId);
                return (
                  <div
                    key={enr._id}
                    className="rounded-2xl border border-[var(--krakye-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[var(--krakye-purple)]/35 transition"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[var(--krakye-purple)]">
                          {yr?.name ?? enr.academicYearId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                            ENROLLMENT_STATUS_BADGE[enr.status] ?? 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {enr.status}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[var(--krakye-text)]">
                        {cls?.name ?? enr.classSectionId}
                      </p>
                      <p className="text-xs text-[var(--krakye-muted)]">
                        Enrolled {formatDate(enr.enrolledAt)}
                        {enr.notes ? ` · ${enr.notes}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {cls && (
                        <Link
                          href={`/dashboard/academics-setup/classes/${cls._id}`}
                          className="px-3 py-1.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40"
                        >
                          Open Class
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => setTab('academics')}
                        className="px-3 py-1.5 rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-semibold cursor-pointer"
                      >
                        View Report Card
                      </button>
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
        <div className="space-y-4">
          {attendanceSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4">
                <p className="text-[11px] text-[var(--krakye-muted)]">Rate</p>
                <p className="text-xl font-bold text-[var(--krakye-text)]">
                  {attendanceSummary.total > 0 ? `${attendanceSummary.attendanceRate}%` : '—'}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4">
                <p className="text-[11px] text-[var(--krakye-muted)]">Present</p>
                <p className="text-xl font-bold text-emerald-600">{attendanceSummary.present}</p>
              </div>
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4">
                <p className="text-[11px] text-[var(--krakye-muted)]">Late</p>
                <p className="text-xl font-bold text-amber-600">{attendanceSummary.late}</p>
              </div>
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4">
                <p className="text-[11px] text-[var(--krakye-muted)]">Absent</p>
                <p className="text-xl font-bold text-rose-600">{attendanceSummary.absent}</p>
              </div>
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4">
                <p className="text-[11px] text-[var(--krakye-muted)]">Excused</p>
                <p className="text-xl font-bold text-blue-600">{attendanceSummary.excused}</p>
              </div>
            </div>
          )}

          {attendanceRecords.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No attendance records logged for {fullName} yet.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
              {attendanceRecords.slice(0, 30).map((rec) => (
                <div key={rec._id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[var(--krakye-text)]">
                      {formatDate(rec.date)}
                    </p>
                    <p className="text-xs text-[var(--krakye-muted)] capitalize">
                      {rec.session} session{rec.remarks ? ` · ${rec.remarks}` : ''}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                      ATTENDANCE_BADGE[rec.status] ?? 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {rec.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: ACADEMICS */}
      {tab === 'academics' && (
        <div className="space-y-4">
          {performance && performance.overallAverage !== null && (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[var(--krakye-muted)]">
                  Overall Academic Average
                </p>
                <p className="text-2xl font-bold text-[var(--krakye-purple)] mt-0.5">
                  {performance.overallAverage}%
                </p>
                <p className="text-[11px] text-[var(--krakye-muted)]">
                  Across {performance.totalEntries} graded assessment
                  {performance.totalEntries === 1 ? '' : 's'}
                </p>
              </div>
              {performance.byTerm.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {performance.byTerm.map((bt) => {
                    const trm = terms.find((t) => t._id === bt.id);
                    return (
                      <div
                        key={bt.id}
                        className="px-3 py-2 rounded-xl bg-[var(--krakye-bg)]/70 text-xs"
                      >
                        <p className="text-[10px] text-[var(--krakye-muted)]">
                          {trm?.name ?? 'Term'}
                        </p>
                        <p className="font-bold text-[var(--krakye-text)]">{bt.average}%</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">
                Academic Report Card
              </h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Select a term to review subject-by-subject scores and grades.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={rcTermId}
                onChange={(e) => setRcTermId(e.target.value)}
                className="rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-2 text-xs font-semibold"
              >
                {terms.map((t) => {
                  const yr = yearById.get(t.academicYearId);
                  return (
                    <option key={t._id} value={t._id}>
                      {yr ? `${yr.name} · ` : ''}
                      {t.name}
                    </option>
                  );
                })}
              </select>
              <Link
                href={`/dashboard/exams?tab=report-cards`}
                className="px-3.5 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold"
              >
                Open Exams
              </Link>
            </div>
          </div>

          {loadingRc ? (
            <div className="h-40 rounded-2xl bg-white border border-[var(--krakye-border)] animate-pulse" />
          ) : rcSubjects.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No graded assessments recorded for this term yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rcSubjects.map((grp) => (
                <div
                  key={grp.subject._id}
                  className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-[var(--krakye-text)]">
                      {grp.subject.name}
                    </p>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold">
                      <Award className="w-3.5 h-3.5" />
                      {grp.averagePercentage}% ({grp.letterGrade})
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {grp.assessments.map((entry) => (
                      <div
                        key={entry._id}
                        className="flex items-center justify-between text-[var(--krakye-muted)]"
                      >
                        <span>{entry.assessmentId.name}</span>
                        <span className="font-semibold text-[var(--krakye-text)]">
                          {entry.score} / {entry.maxScore}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: FINANCIALS */}
      {tab === 'financials' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4">
              <p className="text-xs text-[var(--krakye-muted)]">Total Billed</p>
              <p className="text-xl font-bold text-[var(--krakye-text)] mt-1">
                {financialTotals.currency} {financialTotals.billed.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4">
              <p className="text-xs text-[var(--krakye-muted)]">Total Paid</p>
              <p className="text-xl font-bold text-emerald-600 mt-1">
                {financialTotals.currency} {financialTotals.paid.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4">
              <p className="text-xs text-[var(--krakye-muted)]">Outstanding Balance</p>
              <p className="text-xl font-bold text-rose-600 mt-1">
                {financialTotals.currency} {financialTotals.balance.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <Link
              href="/dashboard/fees"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold"
            >
              <CreditCard className="w-4 h-4" />
              Manage Fees & Payments
            </Link>
          </div>

          {invoices.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No invoices issued for {fullName} yet.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
              {invoices.map((inv) => (
                <div
                  key={inv._id}
                  className="p-4 flex items-center justify-between gap-4 hover:bg-[var(--krakye-bg)]/40 transition"
                >
                  <div>
                    <p className="text-sm font-bold text-[var(--krakye-text)]">
                      {inv.invoiceNumber}
                    </p>
                    <p className="text-xs text-[var(--krakye-muted)]">
                      Issued {formatDate(inv.issuedAt)} · Paid {inv.currency}{' '}
                      {inv.paidAmount.toLocaleString()} of {inv.totalAmount.toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[var(--krakye-text)]">
                      {inv.currency} {inv.balance.toLocaleString()} due
                    </p>
                    <span className="text-[11px] font-semibold capitalize text-[var(--krakye-purple)]">
                      {inv.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: CAMPUS LIFE (Hostel, Clubs, Library) */}
      {tab === 'campus' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Hostel / Hall */}
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--krakye-text)] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[var(--krakye-purple)]" />
                Hostel / Hall
              </h3>
              <Link
                href="/dashboard/hostels"
                className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
              >
                Manage
              </Link>
            </div>
            {hostelAllocations.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">No hostel room allocated.</p>
            ) : (
              <div className="space-y-2">
                {hostelAllocations.map((a) => {
                  const hName = typeof a.hostelId === 'object' ? a.hostelId.name : a.hostelId;
                  return (
                    <div
                      key={a._id}
                      className="rounded-xl bg-[var(--krakye-bg)]/60 px-3.5 py-2.5 text-xs flex items-center justify-between"
                    >
                      <div>
                        <p className="font-bold text-[var(--krakye-text)]">{hName}</p>
                        <p className="text-[11px] text-[var(--krakye-muted)]">
                          Room {a.roomNumber}
                          {a.bedNumber ? ` · Bed ${a.bedNumber}` : ''}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          a.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Clubs & Societies */}
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--krakye-text)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--krakye-purple)]" />
                Clubs &amp; Societies
              </h3>
              <Link
                href="/dashboard/clubs"
                className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
              >
                Manage
              </Link>
            </div>
            {clubMemberships.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">Not enrolled in any clubs.</p>
            ) : (
              <div className="space-y-2">
                {clubMemberships.map((m) => {
                  const cName = typeof m.clubId === 'object' ? m.clubId.name : m.clubId;
                  return (
                    <div
                      key={m._id}
                      className="rounded-xl bg-[var(--krakye-bg)]/60 px-3.5 py-2.5 text-xs flex items-center justify-between"
                    >
                      <span className="font-bold text-[var(--krakye-text)]">{cName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-purple-50 text-[var(--krakye-purple)] text-[10px] font-semibold capitalize">
                        {m.role}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Library Loans */}
          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--krakye-text)] flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-[var(--krakye-purple)]" />
                Library Records
              </h3>
              <Link
                href="/dashboard/library"
                className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
              >
                Manage
              </Link>
            </div>
            {libraryLoans.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">No books borrowed.</p>
            ) : (
              <div className="space-y-2">
                {libraryLoans.map((l) => {
                  const bTitle = typeof l.bookId === 'object' ? l.bookId.title : l.bookId;
                  return (
                    <div
                      key={l._id}
                      className="rounded-xl bg-[var(--krakye-bg)]/60 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--krakye-text)] truncate">{bTitle}</p>
                        <p className="text-[11px] text-[var(--krakye-muted)]">
                          Due {formatDate(l.dueDate)}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize shrink-0 ${
                          l.status === 'returned'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {l.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Documents & Shop Summary */}
          <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--krakye-text)]">Student Documents</h3>
                <Link
                  href="/dashboard/documents"
                  className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
                >
                  Manage
                </Link>
              </div>
              {studentDocs.length === 0 ? (
                <p className="text-xs text-[var(--krakye-muted)]">No documents uploaded.</p>
              ) : (
                <div className="space-y-1.5">
                  {studentDocs.map((d) => (
                    <div key={d._id} className="flex justify-between text-xs">
                      <a
                        href={d.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-[var(--krakye-purple)] hover:underline"
                      >
                        {d.title}
                      </a>
                      <span className="capitalize text-[var(--krakye-muted)]">{d.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--krakye-text)]">Shop Purchases</h3>
                <Link
                  href="/dashboard/shop"
                  className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
                >
                  Manage
                </Link>
              </div>
              {shopOrders.length === 0 ? (
                <p className="text-xs text-[var(--krakye-muted)]">No school shop purchases.</p>
              ) : (
                <div className="space-y-1.5">
                  {shopOrders.map((o) => (
                    <div key={o._id} className="flex justify-between text-xs">
                      <span className="font-semibold text-[var(--krakye-text)]">
                        {typeof o.itemId === 'object' ? o.itemId.name : o.itemId} × {o.quantity}
                      </span>
                      <span className="text-emerald-600 font-semibold">
                        GHS {o.totalAmount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: SETTINGS */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-4">
            <h2 className="text-base font-bold text-[var(--krakye-text)]">Student Status</h2>
            <p className="text-xs text-[var(--krakye-muted)]">
              Update the student&apos;s enrollment status across the school.
            </p>
            <div className="flex flex-wrap gap-2">
              {(['applicant', 'active', 'inactive', 'transferred', 'graduated'] as StudentStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={savingStatus || student.status === st}
                  onClick={() => void handleStatusChange(st)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize transition cursor-pointer ${
                    student.status === st
                      ? 'bg-[var(--krakye-purple)] text-white'
                      : 'border border-[var(--krakye-border)] text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-red-200 p-6 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-red-700">Danger Zone</h3>
            <p className="text-xs text-[var(--krakye-muted)]">
              Delete this student if they have no linked enrollments, attendance, grades, or
              invoices.
            </p>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full px-4 py-2.5 rounded-xl bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition cursor-pointer"
            >
              Delete Student
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete Student"
        description={`Are you sure you want to delete ${fullName}? This cannot be undone.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
        busy={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDeleteStudent()}
      />
    </div>
  );
}
