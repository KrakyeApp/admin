'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Mail,
  Pencil,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { KpiCard } from '@/components/kpi-card';
import {
  ApiClientError,
  getAcademicYears,
  getClasses,
  getEnrollments,
  getMembers,
  getStudentFeeSummary,
  getStudents,
  getTerms,
  linkStudentGuardian,
  unlinkStudentGuardian,
  updateMember,
  updateStudentGuardian,
  type AcademicYear,
  type ClassSection,
  type Enrollment,
  type GuardianRelationship,
  type PaymentMethod,
  type SchoolMember,
  type Student,
  type StudentFeeSummary,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { StudentFeeAccount } from '@/components/fees/student-fee-account';

type ParentTab = 'overview' | 'personal' | 'students' | 'financials' | 'account';

function formatMoney(amount: number, currency = 'GHS'): string {
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ParentProfilePage() {
  const params = useParams<{ parentId: string }>();
  const router = useRouter();
  const parentUserId = params?.parentId ?? '';

  const [tab, setTab] = useState<ParentTab>('overview');
  const [parent, setParent] = useState<SchoolMember | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [feeSummaries, setFeeSummaries] = useState<StudentFeeSummary[]>([]);

  // The dependant whose fee account the Financials tab shows (the first, until one is picked)
  const [finStudentId, setFinStudentId] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Personal Info edit
  const [editingInfo, setEditingInfo] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  // Link Student form
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linkStudentQuery, setLinkStudentQuery] = useState('');
  const [linkStudentSearchOpen, setLinkStudentSearchOpen] = useState(false);
  const [linkRel, setLinkRel] = useState<GuardianRelationship>('mother');
  const [linkPrimary, setLinkPrimary] = useState(true);
  const [linking, setLinking] = useState(false);
  const [editingRelationshipStudentId, setEditingRelationshipStudentId] = useState<string | null>(null);
  const [relationshipDraft, setRelationshipDraft] = useState<GuardianRelationship>('guardian');
  const [savingRelationship, setSavingRelationship] = useState(false);
  const [unlinkTarget, setUnlinkTarget] = useState<{ studentId: string; studentName: string } | null>(null);
  const [unlinking, setUnlinking] = useState(false);

  // Account toggle
  const [togglingAccount, setTogglingAccount] = useState(false);

  const loadProfile = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !parentUserId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [membersRes, studentsRes, yearsRes, termsRes, classesRes, enrollRes] = await Promise.all([
        getMembers(token, 'parent'),
        getStudents(token),
        getAcademicYears(token),
        getTerms(token),
        getClasses(token),
        getEnrollments(token, { status: 'enrolled' }),
      ]);

      const found =
        membersRes.members.find((m) => m.userId === parentUserId) ?? null;
      setParent(found);
      if (found) {
        setFirstName(found.firstName);
        setLastName(found.lastName);
        setEmail(found.email ?? '');
        setPhone(found.phone ?? '');
      }

      setStudents(studentsRes.students);
      setYears(yearsRes.academicYears);
      setTerms(termsRes.terms);
      setClasses(classesRes.classes);
      setEnrollments(enrollRes.enrollments);

      // Load student fee summaries for linked students (optional fees module)
      const linked = studentsRes.students.filter((s) =>
        s.guardians.some((g) => g.userId === parentUserId),
      );
      if (linked.length > 0) {
        const feeResults = await Promise.allSettled(
          linked.map((st) => getStudentFeeSummary(token, st._id)),
        );
        const combined: StudentFeeSummary[] = [];
        for (const r of feeResults) {
          if (r.status === 'fulfilled') {
            combined.push(r.value);
          }
        }
        setFeeSummaries(combined);
      } else {
        setFeeSummaries([]);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load guardian profile');
    } finally {
      setLoading(false);
    }
  }, [parentUserId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadProfile());
  }, [loadProfile]);

  const classById = useMemo(() => new Map(classes.map((c) => [c._id, c])), [classes]);
  const currentYear = useMemo(
    () => years.find((y) => y.isCurrent) ?? years[0] ?? null,
    [years],
  );

  const linkedStudents = useMemo(() => {
    return students
      .map((st) => {
        const link = st.guardians.find((g) => g.userId === parentUserId);
        if (!link) return null;
        const currentEnroll =
          (currentYear
            ? enrollments.find(
                (e) => e.studentId === st._id && e.academicYearId === currentYear._id,
              )
            : undefined) ?? enrollments.find((e) => e.studentId === st._id);
        const cls = currentEnroll ? classById.get(currentEnroll.classSectionId) : undefined;
        return { student: st, link, currentClass: cls };
      })
      .filter(
        (x): x is { student: Student; link: Student['guardians'][number]; currentClass: ClassSection | undefined } =>
          x !== null,
      );
  }, [students, parentUserId, currentYear, enrollments, classById]);

  const financeStudent =
    linkedStudents.find((x) => x.student._id === finStudentId)?.student ?? linkedStudents[0]?.student ?? null;

  const unlinkedStudents = useMemo(() => {
    const linkedIds = new Set(linkedStudents.map((x) => x.student._id));
    return students.filter((s) => !linkedIds.has(s._id));
  }, [students, linkedStudents]);
  const matchingUnlinkedStudents = useMemo(() => {
    const query = linkStudentQuery.trim().toLowerCase();
    if (!query) return unlinkedStudents;
    return unlinkedStudents.filter((student) =>
      `${student.firstName} ${student.middleName ?? ''} ${student.lastName} ${student.studentNumber}`
        .toLowerCase()
        .includes(query),
    );
  }, [linkStudentQuery, unlinkedStudents]);

  function getStudentClassLabel(studentId: string): string {
    const enrollment =
      (currentYear
        ? enrollments.find(
            (item) => item.studentId === studentId && item.academicYearId === currentYear._id,
          )
        : undefined) ?? enrollments.find((item) => item.studentId === studentId);
    return enrollment ? classById.get(enrollment.classSectionId)?.name ?? 'Class unavailable' : 'No class assigned';
  }

  const isPrimaryAnywhere = useMemo(
    () => linkedStudents.some((x) => x.link.isPrimary),
    [linkedStudents],
  );


  const financialTotals = useMemo(() => {
    let billed = 0;
    let paid = 0;
    let balance = 0;
    let currency = 'GHS';
    for (const summary of feeSummaries) {
      billed += summary.totals.totalBilled;
      paid += summary.totals.totalPaid;
      balance += summary.totals.totalBalance;
      const candidateCurrency =
        summary.invoices[0]?.currency ??
        summary.balancesByYear[0]?.currency ??
        summary.payments[0]?.currency;
      if (candidateCurrency) currency = candidateCurrency;
    }
    return { billed, paid, balance, currency };
  }, [feeSummaries]);

  const financialHistory = useMemo(() => {
    const entries: Array<
      | {
          type: 'bill';
          date: string;
          studentId: string;
          invoice: StudentFeeSummary['invoices'][number];
        }
      | {
          type: 'payment';
          date: string;
          studentId: string;
          payment: {
            receiptNumber: string;
            amount: number;
            currency: string;
            method: PaymentMethod;
            reference?: string;
            notes?: string;
            paidAt: string;
          };
        }
    > = [];

    for (const summary of feeSummaries) {
      for (const invoice of summary.invoices) {
        entries.push({
          type: 'bill',
          date: invoice.issuedAt,
          studentId: summary.studentId,
          invoice,
        });
      }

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
      for (const payment of summary.payments) {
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

      for (const payment of paymentsByReceipt.values()) {
        entries.push({
          type: 'payment',
          date: payment.paidAt,
          studentId: summary.studentId,
          payment,
        });
      }
    }

    return entries.sort((a, b) => b.date.localeCompare(a.date));
  }, [feeSummaries]);

  async function handleSaveInfo(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !parent) return;
    setSavingInfo(true);
    setError(null);
    setNotice(null);
    try {
      const { member } = await updateMember(token, parent.membershipId, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim() ? email.trim().toLowerCase() : null,
        phone: phone.trim() || null,
      });
      setParent(member);
      setEditingInfo(false);
      setNotice('Guardian details updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update guardian');
    } finally {
      setSavingInfo(false);
    }
  }

  async function handleLinkStudent(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !linkStudentId) return;
    setLinking(true);
    setError(null);
    setNotice(null);
    try {
      await linkStudentGuardian(token, linkStudentId, {
        userId: parentUserId,
        relationship: linkRel,
        isPrimary: linkPrimary,
      });
      setLinkStudentId('');
      setLinkStudentQuery('');
      setLinkStudentSearchOpen(false);
      setShowLinkForm(false);
      await loadProfile();
      setNotice('Student linked to guardian.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to link student');
    } finally {
      setLinking(false);
    }
  }

  async function handleSaveRelationship(studentId: string) {
    const token = getAccessToken();
    if (!token) {
      setError('Your session has expired. Please sign in again.');
      return;
    }

    setSavingRelationship(true);
    setError(null);
    setNotice(null);
    try {
      const { student: updated } = await updateStudentGuardian(
        token,
        studentId,
        parentUserId,
        { relationship: relationshipDraft },
      );
      setStudents((current) => current.map((item) => item._id === updated._id ? updated : item));
      setEditingRelationshipStudentId(null);
      setNotice('Guardian relationship updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update guardian relationship');
    } finally {
      setSavingRelationship(false);
    }
  }

  async function handleUnlinkStudent() {
    const token = getAccessToken();
    if (!token || !unlinkTarget) {
      if (!token) setError('Your session has expired. Please sign in again.');
      return;
    }

    setUnlinking(true);
    setError(null);
    setNotice(null);
    try {
      await unlinkStudentGuardian(token, unlinkTarget.studentId, parentUserId);
      setUnlinkTarget(null);
      setEditingRelationshipStudentId(null);
      await loadProfile();
      setNotice('Student unlinked from guardian.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to unlink student');
    } finally {
      setUnlinking(false);
    }
  }

  async function handleToggleAccount() {
    const token = getAccessToken();
    if (!token || !parent) return;
    setTogglingAccount(true);
    setError(null);
    setNotice(null);
    const nextStatus = parent.status === 'suspended' ? 'active' : 'suspended';
    try {
      const { member } = await updateMember(token, parent.membershipId, {
        status: nextStatus,
      });
      setParent(member);
      setNotice(
        nextStatus === 'active'
          ? 'Portal account activated.'
          : 'Portal account deactivated.',
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update portal account');
    } finally {
      setTogglingAccount(false);
    }
  }

  if (loading && !parent) {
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

  if (!parent) {
    return (
      <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-8 text-center space-y-4">
        <p className="text-sm text-red-600">{error ?? 'Guardian not found.'}</p>
        <Link
          href="/dashboard/people/parents"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Parents
        </Link>
      </div>
    );
  }

  const fullName = `${parent.firstName} ${parent.lastName}`;
  const initials = `${parent.firstName[0] ?? ''}${parent.lastName[0] ?? ''}`.toUpperCase();
  const isSuspended = parent.status === 'suspended';

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-xs text-[var(--krakye-muted)]">
          <Link
            href="/dashboard/people/parents"
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--krakye-purple)] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Parents & Guardians
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--krakye-text)]">{fullName}</span>
        </div>
      </div>

      {/* Hero Banner */}
      <div className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white p-6 sm:p-8 shadow-sm">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {parent.photoUrl ? (
              <img
                src={parent.photoUrl}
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
                {isPrimaryAnywhere && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-semibold text-white">
                    <ShieldCheck className="w-3.5 h-3.5" /> Primary Guardian
                  </span>
                )}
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
                {parent.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-purple-200" />
                    {parent.phone}
                  </span>
                )}
                {parent.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-purple-200" />
                    {parent.email}
                  </span>
                )}
              </div>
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
      {notice && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          label="Linked students"
          value={linkedStudents.length}
          icon={<Users />}
          description="Under care"
          className="min-w-0"
        />
        <KpiCard
          label="Outstanding balance"
          value={formatMoney(financialTotals.balance, financialTotals.currency)}
          icon={<CreditCard />}
          accent="amber"
          description={`${financialHistory.length} transaction${financialHistory.length === 1 ? '' : 's'}`}
          className="min-w-0"
        />
        <KpiCard
          label="Total paid"
          value={formatMoney(financialTotals.paid, financialTotals.currency)}
          icon={<CreditCard />}
          accent="green"
          description="Recorded payments"
          className="min-w-0"
        />
        <KpiCard
          label="Portal account"
          value={isSuspended ? 'Deactivated' : 'Active'}
          icon={<UserCheck />}
          accent="blue"
          description="Parent portal access"
          valueClassName="text-xl"
          className="min-w-0"
        />
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--krakye-border)] pb-3">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'personal', label: 'Personal Info' },
            { id: 'students', label: `Students (${linkedStudents.length})` },
            { id: 'financials', label: `Financials (${financialHistory.length})` },
            { id: 'account', label: 'Portal Account' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setNotice(null);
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
              onClick={() => setTab('students')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-[var(--krakye-purple)] flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">
                    Linked Students
                  </p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {linkedStudents.length} dependant{linkedStudents.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>

            <button
              type="button"
              onClick={() => setTab('financials')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">
                    Financial Records
                  </p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {financialTotals.currency} {financialTotals.balance.toLocaleString()} balance
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>

            <button
              type="button"
              onClick={() => setTab('personal')}
              className="group flex items-center justify-between gap-3 rounded-2xl bg-white border border-[var(--krakye-border)] p-4 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Personal Info</p>
                  <p className="text-xs text-[var(--krakye-muted)]">Contact & identity</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>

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
                  <p className="text-sm font-bold text-[var(--krakye-text)]">Portal Account</p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {isSuspended ? 'Deactivated' : 'Active'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)]" />
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-[var(--krakye-text)]">Dependants</h3>
            {linkedStudents.length === 0 ? (
              <p className="text-xs text-[var(--krakye-muted)]">No students linked yet.</p>
            ) : (
              <div className="space-y-2">
                {linkedStudents.map(({ student: st, link, currentClass }) => (
                  <Link
                    key={st._id}
                    href={`/dashboard/people/students/${st._id}`}
                    className="rounded-xl bg-[var(--krakye-bg)]/60 px-3 py-2 flex items-center justify-between text-xs hover:bg-[var(--krakye-tint)]/50 transition"
                  >
                    <span className="font-semibold text-[var(--krakye-text)]">
                      {st.firstName} {st.lastName}
                    </span>
                    <span className="text-[var(--krakye-muted)] capitalize">
                      {currentClass?.name ?? link.relationship}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: PERSONAL INFO */}
      {tab === 'personal' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">
                Personal Information
              </h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Guardian contact details shared across all linked students.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingInfo((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--krakye-border)] text-xs font-semibold cursor-pointer"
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
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
                />
                <p className="mt-1.5 text-[11px] text-[var(--krakye-muted)]">
                  This updates the account email across its school memberships.
                </p>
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
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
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
                <p className="text-[11px] text-[var(--krakye-muted)]">Phone Number</p>
                <p className="font-semibold text-[var(--krakye-text)] mt-0.5">
                  {parent.phone ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--krakye-bg)]/60 p-3.5">
                <p className="text-[11px] text-[var(--krakye-muted)]">Email Address</p>
                <p className="font-semibold text-[var(--krakye-text)] mt-0.5">
                  {parent.email ?? '—'}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: STUDENTS / DEPENDANTS */}
      {tab === 'students' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold text-[var(--krakye-text)]">
                Linked Students / Dependants
              </h2>
              <p className="text-xs text-[var(--krakye-muted)]">
                Students under {fullName}&apos;s care.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const nextOpen = !showLinkForm;
                setShowLinkForm(nextOpen);
                if (!nextOpen) {
                  setLinkStudentId('');
                  setLinkStudentQuery('');
                  setLinkStudentSearchOpen(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showLinkForm ? 'Close' : 'Link Student'}
            </button>
          </div>

          {showLinkForm && (
            <form
              onSubmit={handleLinkStudent}
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
            >
              <div
                className="relative sm:col-span-3"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setLinkStudentSearchOpen(false);
                  }
                }}
              >
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Search student
                </label>
                <input
                  id="linkStudentSearch"
                  type="search"
                  role="combobox"
                  value={linkStudentQuery}
                  onChange={(e) => {
                    setLinkStudentQuery(e.target.value);
                    setLinkStudentId('');
                    setLinkStudentSearchOpen(true);
                  }}
                  onFocus={() => setLinkStudentSearchOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setLinkStudentSearchOpen(false);
                  }}
                  aria-label="Search students by name or student ID"
                  aria-autocomplete="list"
                  aria-haspopup="listbox"
                  aria-expanded={linkStudentSearchOpen && !linkStudentId}
                  aria-controls="unlinked-student-options"
                  placeholder="Search by student name or ID..."
                  autoComplete="off"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                />
                {linkStudentSearchOpen && !linkStudentId && (
                  <div
                    id="unlinked-student-options"
                    role="listbox"
                    aria-label="Unlinked students"
                    className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border border-[var(--krakye-border)] bg-white p-1.5 shadow-lg"
                  >
                    {matchingUnlinkedStudents.length ? (
                      <>
                        {matchingUnlinkedStudents.slice(0, 8).map((student) => (
                          <button
                            key={student._id}
                            type="button"
                            role="option"
                            aria-selected={false}
                            onClick={() => {
                              setLinkStudentId(student._id);
                              setLinkStudentQuery(
                                `${student.firstName} ${student.middleName ? `${student.middleName} ` : ''}${student.lastName} (${student.studentNumber})`,
                              );
                              setLinkStudentSearchOpen(false);
                            }}
                            className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-[var(--krakye-tint)]"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium text-[var(--krakye-text)]">
                                {student.firstName} {student.middleName ? `${student.middleName} ` : ''}{student.lastName}
                              </span>
                              <span className="block text-xs text-[var(--krakye-muted)]">
                                {student.studentNumber}
                              </span>
                            </span>
                            <span className="shrink-0 text-xs text-[var(--krakye-muted)]">
                              {getStudentClassLabel(student._id)}
                            </span>
                          </button>
                        ))}
                        {matchingUnlinkedStudents.length > 8 && (
                          <p className="px-3 py-2 text-xs text-[var(--krakye-muted)]">
                            Showing 8 matches. Type more to narrow the results.
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="px-3 py-2 text-sm text-[var(--krakye-muted)]">
                        {linkStudentQuery.trim()
                          ? 'No unlinked students match your search.'
                          : 'No unlinked students available.'}
                      </p>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Relationship
                </label>
                <StyledSelect
                  value={linkRel}
                  onChange={(e) => setLinkRel(e.target.value as GuardianRelationship)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="mother">Mother</option>
                  <option value="father">Father</option>
                  <option value="guardian">Guardian</option>
                  <option value="other">Other</option>
                </StyledSelect>
              </div>
              <div className="flex items-center justify-between gap-2 sm:col-span-2">
                <label className="flex items-center gap-1.5 text-xs text-[var(--krakye-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={linkPrimary}
                    onChange={(e) => setLinkPrimary(e.target.checked)}
                  />
                  Primary
                </label>
                <button
                  type="submit"
                  disabled={linking || !linkStudentId}
                  className="px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {linking ? 'Linking...' : 'Link'}
                </button>
              </div>
            </form>
          )}

          {linkedStudents.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              No students linked to {fullName} yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {linkedStudents.map(({ student: st, link, currentClass }) => {
                const stInitials = `${st.firstName[0] ?? ''}${st.lastName[0] ?? ''}`.toUpperCase();
                const studentName = `${st.firstName} ${st.lastName}`;
                const isEditingRelationship = editingRelationshipStudentId === st._id;
                return (
                  <div
                    key={st._id}
                    role="link"
                    tabIndex={0}
                    onClick={() => router.push(`/dashboard/people/students/${st._id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        router.push(`/dashboard/people/students/${st._id}`);
                      }
                    }}
                    className="group rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3 hover:border-[var(--krakye-purple)]/50 hover:shadow-sm transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--krakye-purple)]/40"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        {st.photoUrl ? (
                          <img
                            src={st.photoUrl}
                            alt={studentName}
                            className="w-11 h-11 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <span className="w-11 h-11 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-bold flex items-center justify-center shrink-0">
                            {stInitials}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] truncate transition-colors">
                            {studentName}
                          </p>
                          <p className="text-xs text-[var(--krakye-muted)] truncate mt-0.5">
                            {st.studentNumber}
                            {currentClass ? ` · ${currentClass.name}` : ' · No class assigned'}
                          </p>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 shrink-0 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)] transition-colors" />
                    </div>
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="border-t border-[var(--krakye-border)] pt-3 flex flex-wrap items-center justify-between gap-3 cursor-default"
                    >
                      {isEditingRelationship ? (
                        <div className="flex items-center gap-2">
                          <label htmlFor={`relationship-${st._id}`} className="sr-only">
                            Relationship to {studentName}
                          </label>
                          <StyledSelect
                            id={`relationship-${st._id}`}
                            value={relationshipDraft}
                            disabled={savingRelationship}
                            onChange={(e) => setRelationshipDraft(e.target.value as GuardianRelationship)}
                            className="rounded-lg border border-[var(--krakye-border)] bg-white px-2.5 py-1.5 text-xs capitalize"
                          >
                            <option value="mother">Mother</option>
                            <option value="father">Father</option>
                            <option value="guardian">Guardian</option>
                            <option value="other">Other</option>
                          </StyledSelect>
                          <button
                            type="button"
                            disabled={savingRelationship || relationshipDraft === link.relationship}
                            onClick={() => void handleSaveRelationship(st._id)}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--krakye-purple)] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                          >
                            <Save className="h-3 w-3" />
                            Save
                          </button>
                          <button
                            type="button"
                            disabled={savingRelationship}
                            onClick={() => setEditingRelationshipStudentId(null)}
                            className="rounded-full border border-[var(--krakye-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--krakye-muted)] disabled:opacity-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-[var(--krakye-muted)]">
                              Relationship: <span className="font-semibold capitalize text-[var(--krakye-text)]">{link.relationship}</span>
                            </span>
                            {link.isPrimary && (
                              <span className="rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-[var(--krakye-purple)]">
                                Primary
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setRelationshipDraft(link.relationship);
                                setEditingRelationshipStudentId(st._id);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--krakye-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit relationship
                            </button>
                            <button
                              type="button"
                              onClick={() => setUnlinkTarget({ studentId: st._id, studentName })}
                              className="inline-flex items-center gap-1 rounded-full border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              Unlink
                            </button>
                          </div>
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

      {/* TAB: FINANCIALS */}
      {tab === 'financials' && (
        linkedStudents.length === 0 ? (
          <div className="rounded-3xl border border-gray-100 bg-white p-10 text-center shadow-sm">
            <Users className="mx-auto mb-3 h-9 w-9 text-gray-300" />
            <p className="text-sm font-semibold text-gray-700">No linked students</p>
            <p className="mt-1 text-xs text-gray-500">Link a student to this guardian to see their fee account.</p>
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]">
            <section className="space-y-4 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
              <div>
                <h3 className="text-sm font-bold text-gray-900">Dependants</h3>
                <p className="mt-1 text-xs text-gray-500">Select a student to view their account.</p>
              </div>
              <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-100">
                {linkedStudents.map(({ student: st, currentClass }) => (
                  <button
                    key={st._id}
                    type="button"
                    onClick={() => setFinStudentId(st._id)}
                    className={`w-full px-4 py-3 text-left transition hover:bg-purple-50 cursor-pointer ${
                      financeStudent?._id === st._id ? 'bg-purple-50' : 'bg-white'
                    }`}
                  >
                    <span className="block text-sm font-semibold text-gray-900">
                      {st.firstName} {st.lastName}
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-500">
                      {st.studentNumber}
                      {currentClass ? ` · ${currentClass.name}` : ''}
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <section className="min-w-0 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
              {financeStudent ? (
                <StudentFeeAccount
                  key={financeStudent._id}
                  student={financeStudent}
                  className={linkedStudents.find((x) => x.student._id === financeStudent._id)?.currentClass?.name}
                  years={years}
                  terms={terms}
                />
              ) : null}
            </section>
          </div>
        )
      )}

      {tab === 'account' && (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--krakye-text)]">
              Parent Portal Access
            </h2>
            <p className="text-xs text-[var(--krakye-muted)]">
              Control whether {fullName} can sign in to the Krakye Parent Portal.
            </p>
          </div>
          <button
            type="button"
            disabled={togglingAccount}
            onClick={() => void handleToggleAccount()}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold transition cursor-pointer shrink-0 ${
              isSuspended
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            {isSuspended ? (
              <>
                <UserCheck className="w-4 h-4" />
                Activate Portal Account
              </>
            ) : (
              <>
                <UserX className="w-4 h-4" />
                Deactivate Portal Account
              </>
            )}
          </button>
        </div>
      )}

      <ConfirmModal
        open={Boolean(unlinkTarget)}
        title="Unlink student?"
        description={
          unlinkTarget
            ? `Remove ${unlinkTarget.studentName} from ${fullName}'s linked students? The student record and other guardian links will remain unchanged.`
            : ''
        }
        confirmLabel="Unlink student"
        busyLabel="Unlinking..."
        busy={unlinking}
        onCancel={() => {
          if (!unlinking) setUnlinkTarget(null);
        }}
        onConfirm={() => void handleUnlinkStudent()}
      />
    </div>
  );
}
