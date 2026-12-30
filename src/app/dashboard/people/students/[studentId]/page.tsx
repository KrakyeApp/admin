'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  ArrowLeft,
  BookMarked,
  Building2,
  Camera,
  CalendarCheck,
  CreditCard,
  GraduationCap,
  Loader2,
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
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { DatePicker, getTodayYmd } from '@/components/date-picker';
import { KpiCard } from '@/components/kpi-card';
import { ChoiceChips, Modal, ModalAction, ModalCancel } from '@/components/modal';
import { PickList } from '@/components/pick-list';
import { StudentFeeAccount } from '@/components/fees/student-fee-account';
import { StudentAcademicsPanel } from '@/components/student-academics/student-academics-panel';
import {
  ApiClientError,
  deleteStudent,
  getAcademicYears,
  getClasses,
  getClubMemberships,
  getDocuments,
  getEnrollments,
  getHostelAllocations,
  getLibraryLoans,
  getMembers,
  getPerformanceAnalytics,
  getShopOrders,
  getStudentAttendance,
  getStudentFeeSummary,
  getStudents,
  getTerms,
  linkStudentGuardian,
  updateStudent,
  uploadImage,
  type AcademicYear,
  type AttendanceStatus,
  type AttendanceSummary,
  type ClassSection,
  type ClubMembership,
  type DocumentRecord,
  type Enrollment,
  type GuardianRelationship,
  type HostelAllocation,
  type LibraryLoan,
  type PaymentMethod,
  type PerformanceAnalyticsResponse,
  type SchoolMember,
  type ShopOrder,
  type Student,
  type StudentAttendanceRecord,
  type StudentFeeSummary,
  type StudentStatus,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { PromotionModal } from '@/components/admissions/promotion-modal';
import { StudentReportCardModal } from '@/components/academics/student-report-card-modal';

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

const STATUS_IMPLICATION: Record<StudentStatus, string> = {
  applicant: 'Marks this student as an applicant who is not yet actively enrolled in classes.',
  active: 'Marks this student as actively enrolled and eligible for attendance, assessments, and billing.',
  inactive: 'Temporarily pauses this student’s active status. They remain on record but may be excluded from active rosters.',
  transferred: 'Marks this student as transferred out of the school. Historical records are preserved, while active enrollment stops.',
  graduated: 'Marks this student as graduated. Academic and financial history will be preserved as an alumnus.',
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

function formatMoney(amount: number, currency = 'GHS'): string {
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function StudentProfilePage() {
  const params = useParams<{ studentId: string }>();
  const router = useRouter();
  const studentId = params?.studentId ?? '';

  const [tab, setTab] = useState<ProfileTab>('overview');
  const [promotionOpen, setPromotionOpen] = useState(false);
  const [reportCardYearId, setReportCardYearId] = useState('');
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
  const [feeSummary, setFeeSummary] = useState<StudentFeeSummary | null>(null);
  const [libraryLoans, setLibraryLoans] = useState<LibraryLoan[]>([]);
  const [clubMemberships, setClubMemberships] = useState<ClubMembership[]>([]);
  const [hostelAllocations, setHostelAllocations] = useState<HostelAllocation[]>([]);
  const [performance, setPerformance] = useState<PerformanceAnalyticsResponse | null>(null);
  const [studentDocs, setStudentDocs] = useState<DocumentRecord[]>([]);
  const [shopOrders, setShopOrders] = useState<ShopOrder[]>([]);

  // Attendance tab filters & interactive donut state
  const [attYearId, setAttYearId] = useState('all');
  const [attTermId, setAttTermId] = useState('all');
  const [attDate, setAttDate] = useState('');
  const [attStatusFilter, setAttStatusFilter] = useState<AttendanceStatus | 'all'>('all');
  const [hoveredAttStatus, setHoveredAttStatus] = useState<AttendanceStatus | null>(null);

  const [hoveredRateIndex, setHoveredRateIndex] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Personal Info state
  const [editingInfo, setEditingInfo] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other' | ''>('');
  const [savingInfo, setSavingInfo] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Link Guardian state
  const [showLinkGuardian, setShowLinkGuardian] = useState(false);
  const [guardianUserId, setGuardianUserId] = useState('');
  const [guardianRel, setGuardianRel] = useState<GuardianRelationship>('mother');
  const [guardianPrimary, setGuardianPrimary] = useState(true);
  const [linkingGuardian, setLinkingGuardian] = useState(false);

  // Settings / Delete state
  const [selectedStatus, setSelectedStatus] = useState<StudentStatus>('active');
  const [confirmStatusOpen, setConfirmStatusOpen] = useState(false);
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
        setSelectedStatus(found.status);
      }

      // Optional module data (attendance, fees, library, clubs, hostels, performance, documents, shop)
      const [attRes, feeRes, libRes, clubRes, hostelRes, perfRes, docRes, shopRes] =
        await Promise.allSettled([
          getStudentAttendance(token, studentId),
          getStudentFeeSummary(token, studentId),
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
      if (feeRes.status === 'fulfilled') {
        setFeeSummary(feeRes.value);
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
  }, [studentId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadProfile());
  }, [loadProfile]);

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

  const termById = useMemo(() => new Map(terms.map((t) => [t._id, t])), [terms]);

  const financialTotals = useMemo(() => {
    const currency =
      feeSummary?.invoices?.[0]?.currency ??
      feeSummary?.balancesByYear?.[0]?.currency ??
      feeSummary?.payments?.[0]?.currency ??
      'GHS';
    return {
      billed: feeSummary?.totals.totalBilled ?? 0,
      discount: feeSummary?.totals.totalDiscount ?? 0,
      paid: feeSummary?.totals.totalPaid ?? 0,
      balance: feeSummary?.totals.totalBalance ?? 0,
      currency,
    };
  }, [feeSummary]);

  const studentPaymentHistory = useMemo(() => {
    const paymentsByReceipt = new Map<
      string,
      {
        receiptNumber: string;
        amount: number;
        currency: string;
        method: PaymentMethod;
        reference?: string;
        notes?: string;
        paidAt: string;
      }
    >();
    for (const payment of feeSummary?.payments ?? []) {
      const current = paymentsByReceipt.get(payment.receiptNumber) ?? {
        receiptNumber: payment.receiptNumber,
        amount: 0,
        currency: payment.currency || 'GHS',
        method: payment.method,
        reference: payment.reference,
        notes: payment.notes,
        paidAt: payment.paidAt,
      };
      current.amount += payment.amount;
      paymentsByReceipt.set(payment.receiptNumber, current);
    }
    return Array.from(paymentsByReceipt.values());
  }, [feeSummary]);

  const financialHistory = useMemo(() => {
    return [
      ...(feeSummary?.invoices ?? []).map((invoice) => ({
        type: 'bill' as const,
        date: invoice.issuedAt,
        invoice,
      })),
      ...studentPaymentHistory.map((payment) => ({
        type: 'payment' as const,
        date: payment.paidAt,
        payment,
      })),
    ].sort((a, b) => b.date.localeCompare(a.date));
  }, [feeSummary, studentPaymentHistory]);

  const attYearTerms = useMemo(
    () => (attYearId === 'all' ? terms : terms.filter((t) => t.academicYearId === attYearId)),
    [terms, attYearId],
  );

  const filteredAttendanceRecords = useMemo(() => {
    const selectedYear = attYearId !== 'all' ? yearById.get(attYearId) : undefined;
    const selectedTerm = attTermId !== 'all' ? termById.get(attTermId) : undefined;
    const yearStart = selectedYear?.startDate.slice(0, 10);
    const yearEnd = selectedYear?.endDate.slice(0, 10);
    const termStart = selectedTerm?.startDate.slice(0, 10);
    const termEnd = selectedTerm?.endDate.slice(0, 10);

    return attendanceRecords.filter((rec) => {
      const recYmd = rec.date.slice(0, 10);
      if (attDate && recYmd !== attDate) return false;
      if (yearStart && yearEnd && (recYmd < yearStart || recYmd > yearEnd)) return false;
      if (termStart && termEnd && (recYmd < termStart || recYmd > termEnd)) return false;
      return true;
    });
  }, [attendanceRecords, attYearId, attTermId, attDate, yearById, termById]);

  const filteredAttendanceStats = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    let excused = 0;
    for (const rec of filteredAttendanceRecords) {
      if (rec.status === 'present') present += 1;
      else if (rec.status === 'late') late += 1;
      else if (rec.status === 'absent') absent += 1;
      else if (rec.status === 'excused') excused += 1;
    }
    const total = filteredAttendanceRecords.length;
    const attendanceRate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
    return { total, present, late, absent, excused, attendanceRate };
  }, [filteredAttendanceRecords]);

  const displayedAttendanceRecords = useMemo(() => {
    if (attStatusFilter === 'all') return filteredAttendanceRecords;
    return filteredAttendanceRecords.filter((rec) => rec.status === attStatusFilter);
  }, [filteredAttendanceRecords, attStatusFilter]);

  const attendanceRateSeries = useMemo(() => {
    if (filteredAttendanceRecords.length === 0) return [];

    const sorted = [...filteredAttendanceRecords].sort((a, b) =>
      a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)),
    );
    const uniqueDays = new Set(sorted.map((r) => r.date.slice(0, 10))).size;
    const mode: 'day' | 'week' | 'month' =
      uniqueDays > 20 ? 'month' : uniqueDays > 10 ? 'week' : 'day';

    const buckets = new Map<
      string,
      { key: string; label: string; attended: number; total: number }
    >();

    for (const rec of sorted) {
      const ymd = rec.date.slice(0, 10);
      let key = ymd;
      let label = new Date(`${ymd}T00:00:00`).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });

      if (mode === 'month') {
        key = ymd.slice(0, 7);
        label = new Date(`${key}-01T00:00:00`).toLocaleDateString(undefined, {
          month: 'short',
          year: '2-digit',
        });
      } else if (mode === 'week') {
        const d = new Date(`${ymd}T00:00:00`);
        const dayOfWeek = d.getDay();
        const diff = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
        const monday = new Date(d);
        monday.setDate(diff);
        key = monday.toISOString().slice(0, 10);
        label = monday.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        });
      }

      const current = buckets.get(key) ?? { key, label, attended: 0, total: 0 };
      current.total += 1;
      if (rec.status === 'present' || rec.status === 'late') {
        current.attended += 1;
      }
      buckets.set(key, current);
    }

    return Array.from(buckets.values()).map((b) => ({
      ...b,
      rate: b.total > 0 ? Math.round((b.attended / b.total) * 100) : 0,
    }));
  }, [filteredAttendanceRecords]);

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
      toast.success('Personal information updated.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update student');
    } finally {
      setSavingInfo(false);
    }
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !student) return;

    const token = getAccessToken();
    if (!token) {
      toast.error('Your session has expired. Please sign in again.');
      return;
    }

    setUploadingPhoto(true);
    setError(null);
    try {
      const uploaded = await uploadImage(token, file);
      const { student: updated } = await updateStudent(token, student._id, {
        photoUrl: uploaded.url,
      });
      setStudent(updated);
      toast.success('Student photo updated.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to upload student photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleLinkGuardian(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !student || !guardianUserId) return;
    setLinkingGuardian(true);
    setError(null);
    try {
      const { student: updated } = await linkStudentGuardian(token, student._id, {
        userId: guardianUserId,
        relationship: guardianRel,
        isPrimary: guardianPrimary,
      });
      setStudent(updated);
      setGuardianUserId('');
      setShowLinkGuardian(false);
      toast.success('Guardian linked to student.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to link guardian');
    } finally {
      setLinkingGuardian(false);
    }
  }

  async function handleStatusChange(nextStatus: StudentStatus) {
    const token = getAccessToken();
    if (!token || !student) return;
    setSavingStatus(true);
    setError(null);
    try {
      const { student: updated } = await updateStudent(token, student._id, { status: nextStatus });
      setStudent(updated);
      setSelectedStatus(updated.status);
      setConfirmStatusOpen(false);
      toast.success(`Student status updated to ${nextStatus}.`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update status');
      setConfirmStatusOpen(false);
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
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete student');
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
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-sm font-semibold"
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
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handlePhotoChange(e)}
      />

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

        <div className="flex items-center gap-2">
          {currentEnrollment?.status === 'enrolled' ? (
            <button
              type="button"
              onClick={() => setPromotionOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-xs font-semibold text-white transition cursor-pointer shadow-sm"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Promote Student
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setTab('settings')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--krakye-border)] bg-white text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 transition cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--krakye-purple)]" />
            Administration
          </button>
        </div>
      </div>

      <PromotionModal
        open={promotionOpen}
        onClose={() => setPromotionOpen(false)}
        yearId={currentEnrollment?.academicYearId}
        classId={currentEnrollment?.classSectionId}
        studentId={studentId}
        onChanged={() => void loadProfile()}
      />
      <StudentReportCardModal
        open={Boolean(reportCardYearId)}
        onClose={() => setReportCardYearId('')}
        studentId={studentId}
        studentName={fullName}
        academicYearName={yearById.get(reportCardYearId)?.name ?? ''}
        terms={terms.filter((t) => t.academicYearId === reportCardYearId)}
      />

      {/* Permanent Identity Hero Header */}
      <div className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white p-6 sm:p-8 shadow-sm">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="relative w-20 h-20 shrink-0">
              {student.photoUrl ? (
                <NextImage
                  src={student.photoUrl} width={80} height={80} unoptimized={!canOptimizeImage(student.photoUrl)}
                  alt={fullName}
                  className="w-20 h-20 rounded-full object-cover ring-4 ring-white/20"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-white/15 backdrop-blur-xs text-white text-2xl font-bold flex items-center justify-center ring-4 ring-white/20">
                  {initials}
                </div>
              )}
              <button
                type="button"
                aria-label="Change student photo"
                title="Change student photo"
                disabled={uploadingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="krakye-photo-button absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-white text-[var(--krakye-purple)] shadow-sm transition hover:bg-purple-50 disabled:cursor-wait disabled:opacity-70"
              >
                {uploadingPhoto ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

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
        <BrandBannerIllustration />
      </div>

      {/* Alerts */}
      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          label="Current class"
          value={currentClass?.name ?? 'Unassigned'}
          icon={<GraduationCap />}
          description={`${enrollments.length} enrollment record${enrollments.length === 1 ? '' : 's'}`}
          valueClassName="text-xl"
          className="min-w-0"
        />
        <KpiCard
          label="Attendance"
          value={
            attendanceSummary && attendanceSummary.total > 0
              ? `${attendanceSummary.attendanceRate}%`
              : '—'
          }
          icon={<CalendarCheck />}
          accent="blue"
          description={
            attendanceSummary
              ? `${attendanceSummary.present + attendanceSummary.late} / ${attendanceSummary.total} days`
              : 'No attendance data'
          }
          className="min-w-0"
        />
        <KpiCard
          label="Guardians"
          value={student.guardians.length}
          icon={<Users />}
          accent="green"
          description="Linked family contacts"
          className="min-w-0"
        />
        <KpiCard
          label="Fee balance"
          value={formatMoney(financialTotals.balance, financialTotals.currency)}
          icon={<CreditCard />}
          accent="amber"
          description={`${financialHistory.length} transaction${financialHistory.length === 1 ? '' : 's'}`}
          className="min-w-0"
        />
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
            { id: 'financials', label: `Financials (${financialHistory.length})` },
            { id: 'campus', label: 'Campus Life' },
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
              onClick={() => setEditingInfo(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Details
            </button>
          </div>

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

          <Modal
            open={editingInfo}
            onClose={() => setEditingInfo(false)}
            busy={savingInfo}
            icon={Pencil}
            size="lg"
            title={`Edit ${student.firstName} ${student.lastName}`}
            subtitle="Update the details, then save."
          >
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
                  <DatePicker value={dateOfBirth} onChange={setDateOfBirth} maxDate={getTodayYmd()} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                    Gender
                  </label>
                  <StyledSelect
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
                  </StyledSelect>
                </div>
                <div className="sm:col-span-2 flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingInfo}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {savingInfo ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
          </Modal>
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
              onClick={() => {
                setGuardianUserId('');
                setShowLinkGuardian(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Link Guardian
            </button>
          </div>

          <Modal
            open={showLinkGuardian}
            onClose={() => setShowLinkGuardian(false)}
            busy={linkingGuardian}
            onSubmit={handleLinkGuardian}
            icon={Users}
            title={`Link a guardian to ${student.firstName} ${student.lastName}`}
            subtitle="Choose a parent account, then how they are related."
            footerNote={`${availableParents.length} parents not linked yet`}
            footer={
              <>
                <ModalCancel onClick={() => setShowLinkGuardian(false)} disabled={linkingGuardian} />
                <ModalAction disabled={linkingGuardian || !guardianUserId}>
                  {linkingGuardian ? 'Linking...' : 'Link Guardian'}
                </ModalAction>
              </>
            }
          >
            <div className="space-y-4">
              <PickList
                label="Parents"
                items={availableParents.map((p) => ({
                  id: p.userId,
                  title: `${p.firstName} ${p.lastName}`,
                  subtitle: [p.phone, p.email].filter(Boolean).join(' · '),
                  photoUrl: p.photoUrl,
                  keywords: `${p.phone ?? ''} ${p.email ?? ''}`,
                }))}
                selected={guardianUserId ? [guardianUserId] : []}
                onChange={(ids) => setGuardianUserId(ids[0] ?? '')}
                searchPlaceholder="Search by name, phone or email"
                emptyText="Every parent is already linked to this student. Add the parent first under People → Parents."
              />
              <ChoiceChips
                label="Relationship"
                value={guardianRel}
                onChange={setGuardianRel}
                options={[
                  { value: 'mother', label: 'Mother' },
                  { value: 'father', label: 'Father' },
                  { value: 'guardian', label: 'Guardian' },
                  { value: 'other', label: 'Other' },
                ]}
              />
              <label className="flex items-center gap-2 text-xs text-[var(--krakye-text)] cursor-pointer">
                <input type="checkbox" checked={guardianPrimary} onChange={(e) => setGuardianPrimary(e.target.checked)} />
                Primary contact for this student
              </label>
            </div>
          </Modal>

          {student.guardians.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No guardians linked yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[var(--krakye-border)] bg-white">
              <table aria-label="Student guardians" className="min-w-[700px] w-full text-left text-xs">
                <thead className="bg-gray-50/90 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  <tr>
                    <th scope="col" className="px-4 py-3">Guardian</th>
                    <th scope="col" className="px-4 py-3">Relationship</th>
                    <th scope="col" className="px-4 py-3">Phone</th>
                    <th scope="col" className="px-4 py-3">Email</th>
                    <th scope="col" className="px-4 py-3">Primary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {student.guardians.map((guardian) => {
                    const parent = parentById.get(guardian.userId);
                    return (
                      <tr
                        key={guardian.userId}
                        className="transition-colors hover:bg-[var(--krakye-tint)]/35"
                      >
                        <td className="px-4 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--krakye-tint)] text-xs font-bold text-[var(--krakye-purple)]">
                              {parent ? (
                                `${parent.firstName[0]}${parent.lastName[0]}`
                              ) : (
                                <User className="h-4 w-4" />
                              )}
                            </span>
                            <Link
                              href={`/dashboard/people/parents/${guardian.userId}`}
                              className="truncate font-semibold text-[var(--krakye-text)] transition hover:text-[var(--krakye-purple)]"
                            >
                              {parent
                                ? `${parent.firstName} ${parent.lastName}`
                                : guardian.userId}
                            </Link>
                          </div>
                        </td>
                        <td className="px-4 py-3 capitalize text-[var(--krakye-text)]">
                          {guardian.relationship}
                        </td>
                        <td className="px-4 py-3 text-[var(--krakye-text)]">
                          {parent?.phone ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-[var(--krakye-text)]">
                          {parent?.email ?? '—'}
                        </td>
                        <td className="px-4 py-3">
                          {guardian.isPrimary ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-[var(--krakye-purple)]">
                              <ShieldCheck className="h-3 w-3" /> Primary
                            </span>
                          ) : (
                            <span className="text-[var(--krakye-muted)]">—</span>
                          )}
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
            <div className="overflow-x-auto rounded-2xl border border-[var(--krakye-border)] bg-white">
              <table aria-label="Academic journey" className="min-w-[900px] w-full text-left text-xs">
                <thead className="bg-gray-50/90 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  <tr>
                    <th scope="col" className="px-4 py-3">#</th>
                    <th scope="col" className="px-4 py-3">Academic year</th>
                    <th scope="col" className="px-4 py-3">Class</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Enrolled</th>
                    <th scope="col" className="px-4 py-3">Notes</th>
                    <th scope="col" className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {sortedEnrollments.map((enrollment, index) => {
                    const year = yearById.get(enrollment.academicYearId);
                    const classSection = classById.get(enrollment.classSectionId);
                    return (
                      <tr
                        key={enrollment._id}
                        className="transition-colors hover:bg-[var(--krakye-tint)]/35"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-[var(--krakye-muted)]">
                          {index + 1}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-[var(--krakye-purple)]">
                          {year?.name ?? enrollment.academicYearId}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[var(--krakye-text)]">
                          {classSection?.name ?? enrollment.classSectionId}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                              ENROLLMENT_STATUS_BADGE[enrollment.status] ??
                              'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {enrollment.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[var(--krakye-text)]">
                          {formatDate(enrollment.enrolledAt)}
                        </td>
                        <td className="px-4 py-3 text-[var(--krakye-text)]">
                          {enrollment.notes || '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-2">
                            {classSection ? (
                              <Link
                                href={`/dashboard/academics-setup/classes/${classSection._id}`}
                                className="whitespace-nowrap rounded-full border border-[var(--krakye-border)] px-3 py-1.5 text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40"
                              >
                                Open Class
                              </Link>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => setReportCardYearId(enrollment.academicYearId)}
                              className="whitespace-nowrap rounded-full bg-[var(--krakye-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--krakye-purple)] cursor-pointer"
                            >
                              View Report Card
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

      {/* TAB: ATTENDANCE */}
      {tab === 'attendance' && (() => {
        const total = filteredAttendanceStats.total;
        const radius = 58;
        const circumference = 2 * Math.PI * radius;
        const segments: Array<{
          key: AttendanceStatus;
          label: string;
          count: number;
          color: string;
          dotClass: string;
          baseWidth: number;
        }> = [
          {
            key: 'present',
            label: 'Present',
            count: filteredAttendanceStats.present,
            color: '#7C3AED',
            dotClass: 'bg-[#7C3AED]',
            baseWidth: 26,
          },
          {
            key: 'late',
            label: 'Late',
            count: filteredAttendanceStats.late,
            color: '#F5A623',
            dotClass: 'bg-[#F5A623]',
            baseWidth: 22,
          },
          {
            key: 'absent',
            label: 'Absent',
            count: filteredAttendanceStats.absent,
            color: '#F43F5E',
            dotClass: 'bg-rose-500',
            baseWidth: 20,
          },
          {
            key: 'excused',
            label: 'Excused',
            count: filteredAttendanceStats.excused,
            color: '#CBD5E1',
            dotClass: 'bg-slate-300',
            baseWidth: 16,
          },
        ];

        let accumulatedDash = 0;
        const donutArcs = segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          const dash = total > 0 ? (seg.count / total) * circumference : 0;
          const offset = -accumulatedDash;
          accumulatedDash += dash;
          return { ...seg, pct, dash, offset };
        });

        const focusedStatus = hoveredAttStatus ?? (attStatusFilter !== 'all' ? attStatusFilter : null);
        const focusedArc = focusedStatus ? donutArcs.find((a) => a.key === focusedStatus) : null;
        const hasFilters =
          attYearId !== 'all' || attTermId !== 'all' || attDate !== '' || attStatusFilter !== 'all';

        return (
          <div className="space-y-4">
            {/* Filters */}
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 flex flex-wrap items-end gap-3">
              <div className="min-w-[170px] flex-1 sm:flex-initial">
                <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1">
                  Academic Year
                </label>
                <StyledSelect
                  value={attYearId}
                  onChange={(e) => {
                    const nextYearId = e.target.value;
                    setAttYearId(nextYearId);
                    if (
                      attTermId !== 'all' &&
                      nextYearId !== 'all' &&
                      termById.get(attTermId)?.academicYearId !== nextYearId
                    ) {
                      setAttTermId('all');
                    }
                  }}
                  className="h-[38px] w-full rounded-xl border border-[var(--krakye-border)] bg-white px-3 text-xs font-semibold"
                >
                  <option value="all">All Academic Years</option>
                  {years.map((y) => (
                    <option key={y._id} value={y._id}>
                      {y.name}
                    </option>
                  ))}
                </StyledSelect>
              </div>

              <div className="min-w-[170px] flex-1 sm:flex-initial">
                <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1">
                  Term
                </label>
                <StyledSelect
                  value={attTermId}
                  onChange={(e) => setAttTermId(e.target.value)}
                  className="h-[38px] w-full rounded-xl border border-[var(--krakye-border)] bg-white px-3 text-xs font-semibold"
                >
                  <option value="all">All Terms</option>
                  {attYearTerms.map((t) => {
                    const yr = yearById.get(t.academicYearId);
                    return (
                      <option key={t._id} value={t._id}>
                        {attYearId === 'all' && yr ? `${yr.name} · ` : ''}
                        {t.name}
                      </option>
                    );
                  })}
                </StyledSelect>
              </div>

              <div className="min-w-[180px] flex-1 sm:flex-initial">
                <label className="block text-[11px] font-semibold text-[var(--krakye-muted)] mb-1">
                  Date
                </label>
                <DatePicker
                  value={attDate}
                  onChange={setAttDate}
                  placeholder="All dates"
                  maxDate={getTodayYmd()}
                />
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setAttYearId('all');
                    setAttTermId('all');
                    setAttDate('');
                    setAttStatusFilter('all');
                  }}
                  className="h-[38px] px-3 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] hover:bg-gray-50 transition cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>

            {/* Compact Interactive Donut + Attendance Rate Line Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-4 rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                      Attendance Breakdown
                    </h3>
                    <p className="text-[11px] text-[var(--krakye-muted)]">
                      Click or hover to filter
                    </p>
                  </div>
                  {attStatusFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setAttStatusFilter('all')}
                      className="text-[11px] font-semibold text-[var(--krakye-purple)] hover:underline cursor-pointer"
                    >
                      Show all
                    </button>
                  )}
                </div>

                <div className="relative flex items-center justify-center my-3">
                  <svg className="w-36 h-36 -rotate-90 overflow-visible" viewBox="0 0 160 160">
                    <circle
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke="#F3F4F6"
                      strokeWidth="18"
                    />
                    {donutArcs.map((arc) => {
                      if (arc.dash <= 0) return null;
                      const isActive =
                        hoveredAttStatus === arc.key || attStatusFilter === arc.key;
                      const isDimmed =
                        focusedStatus !== null && focusedStatus !== arc.key;
                      return (
                        <circle
                          key={arc.key}
                          cx="80"
                          cy="80"
                          r={radius}
                          fill="none"
                          stroke={arc.color}
                          strokeWidth={isActive ? arc.baseWidth + 5 : arc.baseWidth}
                          strokeDasharray={`${arc.dash} ${circumference}`}
                          strokeDashoffset={arc.offset}
                          strokeLinecap="butt"
                          opacity={isDimmed ? 0.35 : 1}
                          className="cursor-pointer transition-all duration-200"
                          onMouseEnter={() => setHoveredAttStatus(arc.key)}
                          onMouseLeave={() => setHoveredAttStatus(null)}
                          onClick={() =>
                            setAttStatusFilter((prev) => (prev === arc.key ? 'all' : arc.key))
                          }
                        />
                      );
                    })}
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    {focusedArc ? (
                      <>
                        <span className="text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                          {focusedArc.count}
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--krakye-muted)]">
                          {focusedArc.label} ({focusedArc.pct}%)
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                          {total > 0 ? `${filteredAttendanceStats.attendanceRate}%` : '—'}
                        </span>
                        <span className="text-[11px] text-[var(--krakye-muted)]">
                          {total} {total === 1 ? 'record' : 'records'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  {donutArcs.map((arc) => {
                    const isSelected = attStatusFilter === arc.key;
                    return (
                      <button
                        key={arc.key}
                        type="button"
                        onMouseEnter={() => setHoveredAttStatus(arc.key)}
                        onMouseLeave={() => setHoveredAttStatus(null)}
                        onClick={() =>
                          setAttStatusFilter((prev) => (prev === arc.key ? 'all' : arc.key))
                        }
                        className={`flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-full text-[11px] transition cursor-pointer border ${
                          isSelected
                            ? 'bg-purple-50 border-[var(--krakye-purple)]/40 text-[var(--krakye-text)] font-semibold'
                            : 'bg-gray-50/70 border-transparent hover:bg-gray-100'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${arc.dotClass}`} />
                          <span className="text-[var(--krakye-muted)]">{arc.label}</span>
                        </span>
                        <span className="font-bold text-[var(--krakye-text)] tabular-nums">
                          {arc.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Attendance Rate Line Chart */}
              <div className="lg:col-span-8 rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                      Attendance Rate Trend
                    </h3>
                    <p className="text-[11px] text-[var(--krakye-muted)]">
                      {hoveredRateIndex !== null && attendanceRateSeries[hoveredRateIndex]
                        ? `${attendanceRateSeries[hoveredRateIndex].label}: ${attendanceRateSeries[hoveredRateIndex].rate}% (${attendanceRateSeries[hoveredRateIndex].attended}/${attendanceRateSeries[hoveredRateIndex].total} attended)`
                        : 'Percentage of present & late sessions over time'}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold tabular-nums">
                    Rate: {total > 0 ? `${filteredAttendanceStats.attendanceRate}%` : '—'}
                  </span>
                </div>

                {attendanceRateSeries.length === 0 ? (
                  <div className="flex-1 min-h-[160px] flex items-center justify-center rounded-xl bg-gray-50/70 border border-dashed border-[var(--krakye-border)] text-xs text-[var(--krakye-muted)]">
                    No attendance data for the selected filters.
                  </div>
                ) : (() => {
                  const chartW = 560;
                  const chartH = 175;
                  const padL = 36;
                  const padR = 16;
                  const padT = 14;
                  const padB = 28;
                  const plotW = chartW - padL - padR;
                  const plotH = chartH - padT - padB;
                  const n = attendanceRateSeries.length;

                  const coords = attendanceRateSeries.map((pt, i) => {
                    const x = n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
                    const y = padT + (1 - pt.rate / 100) * plotH;
                    return { ...pt, x, y };
                  });

                  const linePath = coords
                    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
                    .join(' ');
                  const areaPath =
                    coords.length > 1
                      ? `${linePath} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`
                      : '';

                  const labelStep = Math.max(1, Math.ceil(n / 7));

                  return (
                    <div className="w-full">
                      <svg
                        viewBox={`0 0 ${chartW} ${chartH}`}
                        className="w-full h-44 overflow-visible"
                      >
                        <defs>
                          <linearGradient id="attRateArea" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.22" />
                            <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.01" />
                          </linearGradient>
                        </defs>

                        {[0, 50, 100].map((tick) => {
                          const y = padT + (1 - tick / 100) * plotH;
                          return (
                            <g key={tick}>
                              <line
                                x1={padL}
                                y1={y}
                                x2={chartW - padR}
                                y2={y}
                                stroke="#E5E7EB"
                                strokeWidth="1"
                                strokeDasharray={tick === 0 ? undefined : '3 4'}
                              />
                              <text
                                x={padL - 8}
                                y={y + 3}
                                textAnchor="end"
                                className="fill-gray-400 text-[10px]"
                              >
                                {tick}%
                              </text>
                            </g>
                          );
                        })}

                        {areaPath && <path d={areaPath} fill="url(#attRateArea)" />}

                        {coords.length > 1 && (
                          <path
                            d={linePath}
                            fill="none"
                            stroke="#7C3AED"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}

                        {coords.map((c, idx) => {
                          const isHovered = hoveredRateIndex === idx;
                          const showLabel =
                            idx === 0 || idx === n - 1 || idx % labelStep === 0;
                          return (
                            <g key={c.key}>
                              {showLabel && (
                                <text
                                  x={c.x}
                                  y={chartH - 6}
                                  textAnchor="middle"
                                  className="fill-gray-500 text-[10px]"
                                >
                                  {c.label}
                                </text>
                              )}
                              <circle
                                cx={c.x}
                                cy={c.y}
                                r={isHovered ? 6 : 4}
                                fill={isHovered ? '#7C3AED' : '#FFFFFF'}
                                stroke="#7C3AED"
                                strokeWidth="2.5"
                                className="cursor-pointer transition-all"
                                onMouseEnter={() => setHoveredRateIndex(idx)}
                                onMouseLeave={() => setHoveredRateIndex(null)}
                              />
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  );
                })()}

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--krakye-border)]/70 text-[11px] text-[var(--krakye-muted)]">
                  <span>
                    {attStatusFilter !== 'all'
                      ? `Table filtered: ${attStatusFilter.charAt(0).toUpperCase() + attStatusFilter.slice(1)} (${displayedAttendanceRecords.length} of ${total})`
                      : `Showing ${displayedAttendanceRecords.length} attendance record${displayedAttendanceRecords.length === 1 ? '' : 's'}`}
                  </span>
                  <Link
                    href="/dashboard/attendance"
                    className="font-semibold text-[var(--krakye-purple)] hover:underline whitespace-nowrap"
                  >
                    Open Attendance Register →
                  </Link>
                </div>
              </div>
            </div>

            {/* Attendance Table */}
            {displayedAttendanceRecords.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-8 text-center text-xs text-[var(--krakye-muted)]">
                {attendanceRecords.length === 0
                  ? `No attendance records logged for ${fullName} yet.`
                  : 'No attendance records match your selected filters.'}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-gray-200/70 bg-white">
                <div className="hidden grid-cols-[2.5rem_1.2fr_1fr_0.9fr_1.5fr] items-center gap-3 bg-gray-50/90 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400 sm:grid">
                  <span>#</span>
                  <span>Date</span>
                  <span>Session</span>
                  <span>Status</span>
                  <span>Remarks</span>
                </div>
                {displayedAttendanceRecords.map((rec, index) => (
                  <div
                    key={rec._id}
                    className="grid grid-cols-1 items-start gap-3 border-t border-gray-100 px-4 py-3 transition-colors hover:bg-[var(--krakye-tint)]/35 sm:grid-cols-[2.5rem_1.2fr_1fr_0.9fr_1.5fr] sm:items-center"
                  >
                    <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500 sm:flex">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                        Date
                      </span>
                      <p className="truncate text-sm font-medium text-gray-800">
                        {formatDate(rec.date)}
                      </p>
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                        Session
                      </span>
                      <p className="text-xs font-medium capitalize text-gray-600">
                        {rec.session === 'daily' ? 'Full Day' : rec.session}
                      </p>
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                        Status
                      </span>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                          ATTENDANCE_BADGE[rec.status] ?? 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:hidden">
                        Remarks
                      </span>
                      <p className="truncate text-xs text-gray-500">{rec.remarks || '—'}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB: ACADEMICS */}
      {tab === 'academics' && (
        <StudentAcademicsPanel studentId={studentId} years={years} terms={terms} enrollments={enrollments} />
      )}

      {/* TAB: FINANCIALS */}
      {tab === 'financials' && (
        <section className="min-w-0 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
          <StudentFeeAccount
            student={student}
            className={currentClass?.name}
            years={years}
            terms={terms}
            onChanged={() => void loadProfile()}
          />
        </section>
      )}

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
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">Student Status</h2>
              <p className="text-xs text-[var(--krakye-muted)] mt-1">
                Select a status and click Save Status to apply the change.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['applicant', 'active', 'inactive', 'transferred', 'graduated'] as StudentStatus[]).map((st) => {
                const hasRecords =
                  enrollments.length > 0 ||
                  attendanceRecords.length > 0 ||
                  financialHistory.length > 0 ||
                  (performance?.totalEntries ?? 0) > 0;
                const isBlockedApplicant =
                  st === 'applicant' && student.status !== 'applicant' && hasRecords;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={savingStatus || isBlockedApplicant}
                    title={
                      isBlockedApplicant
                        ? 'Students with existing records cannot be reverted to applicant'
                        : undefined
                    }
                    onClick={() => setSelectedStatus(st)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold capitalize transition ${
                      isBlockedApplicant
                        ? 'border border-[var(--krakye-border)] text-[var(--krakye-muted)] opacity-45 cursor-not-allowed'
                        : selectedStatus === st
                          ? 'bg-[var(--krakye-purple)] text-white cursor-pointer'
                          : 'border border-[var(--krakye-border)] text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 cursor-pointer'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[var(--krakye-muted)]">
              {STATUS_IMPLICATION[selectedStatus]}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              {selectedStatus !== student.status && (
                <button
                  type="button"
                  disabled={savingStatus}
                  onClick={() => setSelectedStatus(student.status)}
                  className="px-4 py-2 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] transition cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                disabled={savingStatus || selectedStatus === student.status}
                onClick={() => setConfirmStatusOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Status
              </button>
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
              className="w-full px-4 py-2.5 rounded-full bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition cursor-pointer"
            >
              Delete Student
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmStatusOpen}
        title={`Change Status to ${selectedStatus.charAt(0).toUpperCase() + selectedStatus.slice(1)}`}
        description={`Change ${fullName}'s status from ${student.status} to ${selectedStatus}? ${STATUS_IMPLICATION[selectedStatus]}`}
        confirmLabel="Confirm Change"
        busyLabel="Saving..."
        busy={savingStatus}
        onCancel={() => setConfirmStatusOpen(false)}
        onConfirm={() => void handleStatusChange(selectedStatus)}
      />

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
