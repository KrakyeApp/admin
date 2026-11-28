'use client';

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
  User,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  getAcademicYears,
  getClasses,
  getEnrollments,
  getInvoices,
  getMembers,
  getStudents,
  linkStudentGuardian,
  updateMember,
  type AcademicYear,
  type ClassSection,
  type Enrollment,
  type GuardianRelationship,
  type Invoice,
  type SchoolMember,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type ParentTab = 'overview' | 'personal' | 'students' | 'financials' | 'account';

function formatDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function ParentProfilePage() {
  const params = useParams<{ parentId: string }>();
  const parentUserId = params?.parentId ?? '';

  const [tab, setTab] = useState<ParentTab>('overview');
  const [parent, setParent] = useState<SchoolMember | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Personal Info edit
  const [editingInfo, setEditingInfo] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  // Link Student form
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linkRel, setLinkRel] = useState<GuardianRelationship>('mother');
  const [linkPrimary, setLinkPrimary] = useState(true);
  const [linking, setLinking] = useState(false);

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
      const [membersRes, studentsRes, yearsRes, classesRes, enrollRes] = await Promise.all([
        getMembers(token, 'parent'),
        getStudents(token),
        getAcademicYears(token),
        getClasses(token),
        getEnrollments(token, { status: 'enrolled' }),
      ]);

      const found =
        membersRes.members.find((m) => m.userId === parentUserId) ?? null;
      setParent(found);
      if (found) {
        setFirstName(found.firstName);
        setLastName(found.lastName);
        setPhone(found.phone ?? '');
      }

      setStudents(studentsRes.students);
      setYears(yearsRes.academicYears);
      setClasses(classesRes.classes);
      setEnrollments(enrollRes.enrollments);

      // Load invoices for linked students (optional fees module)
      const linked = studentsRes.students.filter((s) =>
        s.guardians.some((g) => g.userId === parentUserId),
      );
      if (linked.length > 0) {
        const invResults = await Promise.allSettled(
          linked.map((st) => getInvoices(token, { studentId: st._id })),
        );
        const combined: Invoice[] = [];
        for (const r of invResults) {
          if (r.status === 'fulfilled') {
            combined.push(...r.value.invoices);
          }
        }
        setInvoices(combined);
      } else {
        setInvoices([]);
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
  const studentById = useMemo(() => new Map(students.map((s) => [s._id, s])), [students]);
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

  const unlinkedStudents = useMemo(() => {
    const linkedIds = new Set(linkedStudents.map((x) => x.student._id));
    return students.filter((s) => !linkedIds.has(s._id));
  }, [students, linkedStudents]);

  const isPrimaryAnywhere = useMemo(
    () => linkedStudents.some((x) => x.link.isPrimary),
    [linkedStudents],
  );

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
      setShowLinkForm(false);
      await loadProfile();
      setNotice('Student linked to guardian.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to link student');
    } finally {
      setLinking(false);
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
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-sm font-semibold"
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
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white p-6 sm:p-8 shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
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
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Linked Students</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {linkedStudents.length}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">Under care</p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Outstanding Balance</p>
          <p className="text-2xl font-bold text-[var(--krakye-text)] mt-1">
            {financialTotals.currency} {financialTotals.balance.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">
            Across {invoices.length} invoice{invoices.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Total Paid</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">
            {financialTotals.currency} {financialTotals.paid.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">Recorded payments</p>
        </div>
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--krakye-muted)]">Portal Account</p>
          <p className="text-xl font-bold text-[var(--krakye-text)] mt-1">
            {isSuspended ? 'Deactivated' : 'Active'}
          </p>
          <p className="text-[11px] text-[var(--krakye-muted)] mt-1">Parent portal access</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[var(--krakye-border)] pb-3">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'personal', label: 'Personal Info' },
            { id: 'students', label: `Students (${linkedStudents.length})` },
            { id: 'financials', label: `Financials (${invoices.length})` },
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
              onClick={() => setShowLinkForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showLinkForm ? 'Close' : 'Link Student'}
            </button>
          </div>

          {showLinkForm && (
            <form
              onSubmit={handleLinkStudent}
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Student
                </label>
                <select
                  required
                  value={linkStudentId}
                  onChange={(e) => setLinkStudentId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Choose student...</option>
                  {unlinkedStudents.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.firstName} {s.lastName} ({s.studentNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--krakye-text)] mb-1">
                  Relationship
                </label>
                <select
                  value={linkRel}
                  onChange={(e) => setLinkRel(e.target.value as GuardianRelationship)}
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
                    checked={linkPrimary}
                    onChange={(e) => setLinkPrimary(e.target.checked)}
                  />
                  Primary
                </label>
                <button
                  type="submit"
                  disabled={linking || !linkStudentId}
                  className="px-4 py-2 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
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
                return (
                  <Link
                    key={st._id}
                    href={`/dashboard/people/students/${st._id}`}
                    className="group rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex items-center justify-between gap-3 hover:border-[var(--krakye-purple)]/40 hover:shadow-xs transition"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {st.photoUrl ? (
                        <img
                          src={st.photoUrl}
                          alt={`${st.firstName} ${st.lastName}`}
                          className="w-11 h-11 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <span className="w-11 h-11 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-bold flex items-center justify-center shrink-0">
                          {stInitials}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] truncate">
                            {st.firstName} {st.lastName}
                          </p>
                          {link.isPrimary && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-50 text-[var(--krakye-purple)] text-[10px] font-semibold">
                              Primary
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--krakye-muted)] truncate mt-0.5">
                          {st.studentNumber}
                          {currentClass ? ` · ${currentClass.name}` : ''} ·{' '}
                          <span className="capitalize">{link.relationship}</span>
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)] shrink-0" />
                  </Link>
                );
              })}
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
              No invoices found for {fullName}&apos;s linked students.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-[var(--krakye-border)]">
              {invoices.map((inv) => {
                const stId =
                  typeof inv.studentId === 'string' ? inv.studentId : inv.studentId._id;
                const st = studentById.get(stId);
                return (
                  <div
                    key={inv._id}
                    className="p-4 flex items-center justify-between gap-4 hover:bg-[var(--krakye-bg)]/40 transition"
                  >
                    <div>
                      <p className="text-sm font-bold text-[var(--krakye-text)]">
                        {inv.invoiceNumber}
                        {st ? ` · ${st.firstName} ${st.lastName}` : ''}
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
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: PORTAL ACCOUNT */}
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
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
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
    </div>
  );
}
