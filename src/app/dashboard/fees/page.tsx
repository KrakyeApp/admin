'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import {
  BarChart3,
  CreditCard,
  FileText,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  Search,
  Send,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { DatePicker } from '@/components/date-picker';
import { KpiCard } from '@/components/kpi-card';
import { useAdmin } from '@/lib/admin-context';
import {
  ApiClientError,
  createFeeStructure,
  createInvoice,
  deleteFeeStructure,
  generateInvoicesForStructure,
  getAcademicYears,
  getFeeStructures,
  getFeeSummary,
  getGradeLevels,
  getInvoices,
  getStudents,
  getTerms,
  updateFeeStructure,
  type AcademicYear,
  type FeeItem,
  type FeeScope,
  type FeeStructure,
  type GradeLevel,
  type Invoice,
  type PaymentMethod,
  type SchoolFeeSummary,
  type Student,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { useClassRosterOptions } from '@/hooks/use-class-roster';
import {
  PAYMENT_METHOD_LABELS,
  StudentFeeAccount,
  StudentPaymentReceiptModal,
  downloadPaymentReceiptPdf,
  formatDate,
  formatMoney,
  getStudentName,
  type ReceiptTarget,
} from '@/components/fees/student-fee-account';

type FeesTab = 'overview' | 'structures' | 'students' | 'payments';

const SCOPE_LABELS: Record<FeeScope, string> = {
  grade_level: 'Grade Level',
  school_wide: 'School-Wide',
  student: 'Single Student',
};

// Shared with the student and parent pages: see StudentFeeAccount.

export default function FeesPage() {
  const { bootstrap } = useAdmin();
  const [activeTab, setActiveTab] = useState<FeesTab>('overview');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const {
    classes,
    classSectionId,
    setClassSectionId,
    students: classRosterStudents,
    loadingClasses,
    loadingStudents,
    error: rosterError,
  } = useClassRosterOptions();

  // Core data
  const [summary, setSummary] = useState<SchoolFeeSummary | null>(null);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);

  // Filters
  const [filterYearId, setFilterYearId] = useState('');
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [directoryStudents, setDirectoryStudents] = useState<Student[]>([]);
  const [directoryStudentsLoading, setDirectoryStudentsLoading] = useState(true);
  const [directoryStudentsError, setDirectoryStudentsError] = useState<string | null>(null);
  const [studentSearchReloadKey, setStudentSearchReloadKey] = useState(0);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentAccountRefreshKey, setStudentAccountRefreshKey] = useState(0);
  const [recentPaymentsSearch, setRecentPaymentsSearch] = useState('');
  const [recentPaymentsPageSize, setRecentPaymentsPageSize] = useState(10);
  const [recentPaymentsPage, setRecentPaymentsPage] = useState(1);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string | null>(null);

  // Modals
  const [showCreateStructure, setShowCreateStructure] = useState(false);
  const [editingStructureTarget, setEditingStructureTarget] = useState<FeeStructure | null>(null);
  const [showAdHocInvoice, setShowAdHocInvoice] = useState(false);
  const [receiptTarget, setReceiptTarget] = useState<ReceiptTarget | null>(null);
  const [deleteStructureTarget, setDeleteStructureTarget] = useState<FeeStructure | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const showSuccess = (text: string) => {
    setBanner({ type: 'success', text });
    setTimeout(() => setBanner(null), 4000);
  };

  const showError = (err: unknown) => {
    const msg =
      err instanceof ApiClientError || err instanceof Error
        ? err.message
        : 'Something went wrong';
    setBanner({ type: 'error', text: msg });
  };

  const loadAll = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    try {
      const [sumRes, strRes, invRes, yrRes, trmRes, grdRes] = await Promise.all([
        getFeeSummary(token, filterYearId || undefined),
        getFeeStructures(token, { academicYearId: filterYearId || undefined }),
        getInvoices(token, { academicYearId: filterYearId || undefined }),
        getAcademicYears(token),
        getTerms(token),
        getGradeLevels(token),
      ]);
      setSummary(sumRes);
      setStructures(strRes.feeStructures);
      setInvoices(invRes.invoices);
      setYears(yrRes.academicYears);
      setTerms(trmRes.terms);
      setGrades(grdRes.gradeLevels);
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  }, [filterYearId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAll());
  }, [loadAll]);

  useEffect(() => {
    let active = true;
    async function loadStudents() {
      setDirectoryStudentsLoading(true);
      setDirectoryStudentsError(null);
      const token = getAccessToken();
      if (!token) {
        if (active) {
          setDirectoryStudentsError('Sign in again to search students.');
          setDirectoryStudentsLoading(false);
        }
        return;
      }
      try {
        const result = await getStudents(token);
        if (active) setDirectoryStudents(result.students);
      } catch (err) {
        if (active) {
          setDirectoryStudentsError(
            err instanceof Error ? err.message : 'Could not load students for search.',
          );
        }
      } finally {
        if (active) setDirectoryStudentsLoading(false);
      }
    }
    void loadStudents();
    return () => {
      active = false;
    };
  }, [studentSearchReloadKey]);

  const yearMap = useMemo(() => new Map(years.map((y) => [y._id, y.name])), [years]);
  const gradeMap = useMemo(() => new Map(grades.map((g) => [g._id, g.name])), [grades]);

  const studentsInSelectedClass = useMemo(() => {
    if (!classSectionId) return directoryStudents;
    if (loadingStudents || rosterError) return [];
    const rosterIds = new Set(classRosterStudents.map((student) => student._id));
    return directoryStudents.filter((student) => rosterIds.has(student._id));
  }, [classRosterStudents, classSectionId, directoryStudents, loadingStudents, rosterError]);

  const filteredStudents = useMemo(() => {
    const query = studentSearchQuery.trim().toLowerCase();
    if (!query) return [];
    return studentsInSelectedClass.filter((student) =>
      `${student.firstName} ${student.middleName ?? ''} ${student.lastName} ${student.studentNumber}`
        .toLowerCase()
        .includes(query),
    );
  }, [studentSearchQuery, studentsInSelectedClass]);

  const selectedStudent = studentsInSelectedClass.find((student) => student._id === selectedStudentId);

  async function handleDownloadReceiptPdf() {
    if (!receiptTarget) {
      showError(new Error('Select a payment receipt before downloading.'));
      return;
    }
    setDownloadingDocumentId('receipt');
    try {
      await downloadPaymentReceiptPdf({
        schoolName: bootstrap?.school.name ?? 'School',
        crestUrl: bootstrap?.school.crestUrl,
        studentName: receiptTarget.studentName,
        studentNumber: receiptTarget.studentNumber,
        payment: receiptTarget,
      });
    } catch (error) {
      showError(error);
    } finally {
      setDownloadingDocumentId(null);
    }
  }


  const filteredRecentPayments = useMemo(() => {
    const query = recentPaymentsSearch.trim().toLowerCase();
    const payments = summary?.recentPayments ?? [];
    if (!query) return payments;
    return payments.filter((payment) => {
      const { name, number } = getStudentName(payment.studentId);
      return [
        payment.receiptNumber,
        payment.notes ?? '',
        payment.reference ?? '',
        PAYMENT_METHOD_LABELS[payment.method],
        formatMoney(payment.amount, payment.currency),
        formatDate(payment.paidAt),
        name,
        number,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [recentPaymentsSearch, summary]);

  const recentPaymentsPageCount = Math.max(
    1,
    Math.ceil(filteredRecentPayments.length / recentPaymentsPageSize),
  );
  const currentRecentPaymentsPage = Math.min(recentPaymentsPage, recentPaymentsPageCount);
  const visibleRecentPayments = filteredRecentPayments.slice(
    (currentRecentPaymentsPage - 1) * recentPaymentsPageSize,
    currentRecentPaymentsPage * recentPaymentsPageSize,
  );

  async function handleGenerateInvoices(structure: FeeStructure) {
    const token = getAccessToken();
    if (!token) return;
    setBusyId(structure._id);
    try {
      const res = await generateInvoicesForStructure(token, structure._id);
      showSuccess(
        `Published "${structure.name}": ${res.created} invoice(s) created, ${res.skipped} already existed.`,
      );
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteStructure() {
    if (!deleteStructureTarget) return;
    const token = getAccessToken();
    if (!token) return;
    setBusyId(deleteStructureTarget._id);
    try {
      await deleteFeeStructure(token, deleteStructureTarget._id);
      setDeleteStructureTarget(null);
      showSuccess('Fee item deleted. Existing student bills were kept unchanged.');
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setBusyId(null);
    }
  }

  const totals = summary?.totals;
  const netCollectable = Math.max(0, (totals?.totalBilled ?? 0) - (totals?.totalDiscount ?? 0));
  const collectionPct =
    netCollectable > 0
      ? Math.min(100, Math.round(((totals?.totalPaid ?? 0) / netCollectable) * 100))
      : 0;

  const studentStanding = useMemo(() => {
    const byStudent = new Map<string, { paid: number; balance: number }>();
    for (const inv of invoices) {
      const stId = typeof inv.studentId === 'string' ? inv.studentId : inv.studentId._id;
      const curr = byStudent.get(stId) ?? { paid: 0, balance: 0 };
      curr.paid += inv.paidAmount;
      curr.balance += inv.balance;
      byStudent.set(stId, curr);
    }
    let clearedCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;
    for (const s of byStudent.values()) {
      if (s.balance <= 0) clearedCount += 1;
      else if (s.paid > 0) partialCount += 1;
      else unpaidCount += 1;
    }
    return {
      totalStudents: byStudent.size,
      clearedCount,
      partialCount,
      unpaidCount,
    };
  }, [invoices]);

  const paymentMethodData = useMemo(() => {
    const payments = summary?.recentPayments ?? [];
    const byMethod = new Map<string, { amount: number; count: number }>();
    for (const p of payments) {
      const curr = byMethod.get(p.method) ?? { amount: 0, count: 0 };
      curr.amount += p.amount;
      curr.count += 1;
      byMethod.set(p.method, curr);
    }
    const total = Array.from(byMethod.values()).reduce((acc, v) => acc + v.amount, 0);
    return Array.from(byMethod.entries())
      .map(([method, val]) => ({
        method,
        label: PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? method,
        amount: val.amount,
        count: val.count,
        pct: total > 0 ? Math.round((val.amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [summary]);

  const feeStructureData = useMemo(() => {
    const structMap = new Map(structures.map((s) => [s._id, s.name]));
    const byStruct = new Map<string, { name: string; billed: number }>();
    let totalBilledAcrossItems = 0;
    for (const inv of invoices) {
      const key = inv.feeStructureId ?? 'custom';
      const name = inv.feeStructureId
        ? structMap.get(inv.feeStructureId) ?? inv.items.map((item) => item.label).join(', ')
        : 'Custom / Ad-hoc';
      const curr = byStruct.get(key) ?? { name, billed: 0 };
      curr.billed += inv.totalAmount;
      totalBilledAcrossItems += inv.totalAmount;
      byStruct.set(key, curr);
    }
    return Array.from(byStruct.values())
      .map((item) => ({
        ...item,
        pct:
          totalBilledAcrossItems > 0
            ? Math.round((item.billed / totalBilledAcrossItems) * 100)
            : 0,
      }))
      .sort((a, b) => b.billed - a.billed)
      .slice(0, 5);
  }, [invoices, structures]);

  const dailyCollectionsData = useMemo(() => {
    const payments = summary?.recentPayments ?? [];
    const byDay = new Map<string, number>();
    for (const p of payments) {
      const day = p.paidAt.slice(0, 10);
      byDay.set(day, (byDay.get(day) ?? 0) + p.amount);
    }
    const sorted = Array.from(byDay.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7);
    const max = Math.max(1, ...sorted.map((d) => d[1]));
    return sorted.map(([day, amount]) => ({
      day,
      label: new Date(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      amount,
      heightPct: Math.max(10, Math.round((amount / max) * 100)),
    }));
  }, [summary]);

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
<div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-semibold">
                <CreditCard className="w-3.5 h-3.5" />
                Fees &amp; Billing
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[11px] font-bold">
                {collectionPct}% Collected
              </span>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Fees &amp; Billing</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Manage student balances, fee items, bills, and payments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
            <StyledSelect
              value={filterYearId}
              onChange={(e) => setFilterYearId(e.target.value)}
              aria-label="Filter by academic year"
              className="px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-white/25 bg-white/15 backdrop-blur-md text-white focus:outline-none cursor-pointer [&>option]:text-gray-900"
            >
              <option value="">All Academic Years</option>
              {years.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name}
                </option>
              ))}
            </StyledSelect>

            <button
              type="button"
              onClick={() => setActiveTab('students')}
              title="Select a student to record a payment"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 disabled:opacity-50 text-xs font-semibold transition cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              Record Payment
            </button>

            <button
              type="button"
              onClick={() => setShowAdHocInvoice(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 text-xs font-semibold transition cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              Bill Student
            </button>

            <button
              type="button"
              onClick={() => setShowCreateStructure(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Fee Item
            </button>
          </div>
        </div>

  <BrandBannerIllustration />
</div>

      {/* Banner */}
      {banner && (
        <div
          className={`flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-medium border ${
            banner.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          label="Total billed"
          value={formatMoney(totals?.totalBilled ?? 0)}
          icon={<FileText />}
          description={`${studentStanding.totalStudents} billed student${studentStanding.totalStudents === 1 ? '' : 's'}`}
          valueClassName="text-xl"
          className="min-w-0"
        />
        <KpiCard
          label="Collected"
          value={formatMoney(totals?.totalPaid ?? 0)}
          icon={<Wallet />}
          accent="green"
          description={`${collectionPct}% collection rate`}
          valueClassName="text-xl"
          className="min-w-0"
        />
        <KpiCard
          label="Outstanding"
          value={formatMoney(totals?.totalBalance ?? 0)}
          icon={<CreditCard />}
          accent="amber"
          description={`${studentStanding.unpaidCount + studentStanding.partialCount} student${studentStanding.unpaidCount + studentStanding.partialCount === 1 ? '' : 's'} owing`}
          valueClassName="text-xl"
          className="min-w-0"
        />
        <KpiCard
          label="Waivers & discounts"
          value={formatMoney(totals?.totalDiscount ?? 0)}
          icon={<Receipt />}
          accent="blue"
          description={`${totals?.waivedCount ?? 0} waived`}
          valueClassName="text-xl"
          className="min-w-0"
        />
      </div>

      {/* Tabs */}
        <div className="flex gap-1 p-1 bg-white rounded-2xl shadow-sm border border-gray-100 w-fit">
          {(
            [
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'structures', label: 'Fee Items', icon: Layers, count: structures.length },
              { id: 'students', label: 'Students', icon: Users },
              {
                id: 'payments',
                label: 'Recent Payments',
                icon: Wallet,
                count: summary?.recentPayments.length ?? 0,
              },
            ] as Array<{ id: FeesTab; label: string; icon: typeof Layers; count?: number }>
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
                {t.count !== undefined && (
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-full ${
                      activeTab === t.id ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {loading ? (
          <div className="bg-white rounded-3xl p-16 flex items-center justify-center border border-gray-100">
            <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
          </div>
        ) : activeTab === 'overview' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left (6 cols): Borrowers-by-State style Horseshoe Arc Breakdown */}
            <div className="lg:col-span-6 bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-xs flex flex-col justify-between gap-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[var(--krakye-text)]">Revenue Breakdown</h3>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    Billed, collected, and outstanding balances
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-bold tabular-nums">
                  {collectionPct}% collected
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
                {(() => {
                  const paid = totals?.totalPaid ?? 0;
                  const bal = totals?.totalBalance ?? 0;
                  const disc = totals?.totalDiscount ?? 0;
                  const totalSum = paid + bal + disc;
                  const segments = [
                    { key: 'paid', label: 'Collected', value: paid, color: '#7C3AED' },
                    { key: 'bal', label: 'Outstanding', value: bal, color: '#F59E0B' },
                    { key: 'disc', label: 'Waivers', value: disc, color: '#C4B5FD' },
                  ];
                  const active = segments.filter((s) => s.value > 0);
                  const r = 74;
                  const circ = 2 * Math.PI * r;
                  const arcLen = (240 / 360) * circ;
                  const gap = active.length > 1 ? 18 : 0;
                  const usable = Math.max(1, arcLen - Math.max(0, active.length - 1) * gap);

                  let runningOffset = 0;
                  const arcs = active.map((seg) => {
                    const len = Math.max(4, (seg.value / Math.max(1, totalSum)) * usable);
                    const offset = runningOffset;
                    runningOffset += len + gap;
                    return { ...seg, len, offset };
                  });

                  return (
                    <>
                      <div className="relative w-52 h-44 shrink-0 flex items-center justify-center">
                        <svg viewBox="0 0 200 175" className="w-full h-full">
                          <g transform="rotate(150 100 96)">
                            <circle
                              cx="100"
                              cy="96"
                              r={r}
                              fill="none"
                              stroke="#F3F4F6"
                              strokeWidth="14"
                              strokeLinecap="round"
                              strokeDasharray={`${arcLen} ${circ}`}
                            />
                            {arcs.map((seg) => (
                              <circle
                                key={seg.key}
                                cx="100"
                                cy="96"
                                r={r}
                                fill="none"
                                stroke={seg.color}
                                strokeWidth="14"
                                strokeLinecap="round"
                                strokeDasharray={`${seg.len} ${circ}`}
                                strokeDashoffset={-seg.offset}
                              />
                            ))}
                          </g>
                        </svg>
                        <div className="absolute inset-0 pt-3 flex flex-col items-center justify-center text-center">
                          <span className="text-xl font-bold text-[var(--krakye-text)] tabular-nums leading-tight">
                            {formatMoney(totals?.totalBilled ?? totalSum)}
                          </span>
                          <span className="text-xs text-[var(--krakye-muted)] mt-1">Total Billed</span>
                        </div>
                      </div>

                      <div className="flex-1 w-full min-w-0 space-y-4 text-xs">
                        {segments.map((seg) => (
                          <div key={seg.key} className="flex items-center gap-2.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: seg.color }}
                            />
                            <span className="text-[var(--krakye-muted)] font-medium shrink-0">
                              {seg.label}
                            </span>
                            <span className="flex-1 border-b border-dotted border-gray-200" />
                            <span className="font-bold text-[var(--krakye-text)] tabular-nums shrink-0">
                              {formatMoney(seg.value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Right (6 cols): New-Request-Trend style Smooth Curve Chart */}
            <div className="lg:col-span-6 bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[var(--krakye-text)]">Collections Trend</h3>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    Payment inflows &amp; channel distribution
                  </p>
                </div>
                <span className="text-xs font-medium text-[var(--krakye-muted)]">
                  {summary?.recentPayments.length ?? 0} recent
                </span>
              </div>

              {(() => {
                const paid = totals?.totalPaid ?? 0;
                const bal = totals?.totalBalance ?? 0;
                const w = 520;
                const h = 175;
                const padX = 20;
                const padTop = 30;
                const padBot = 24;
                const plotH = h - padTop - padBot;

                const seriesPoints =
                  dailyCollectionsData.length >= 2
                    ? dailyCollectionsData
                    : [
                        { day: 'start', label: 'Start', amount: 0 },
                        ...(dailyCollectionsData.length === 1
                          ? [dailyCollectionsData[0]]
                          : [{ day: 'now', label: 'Current', amount: paid }]),
                      ];

                const maxVal = Math.max(1, paid, bal, ...seriesPoints.map((d) => d.amount));
                const pts = seriesPoints.map((d, i) => {
                  const x =
                    padX + (i / Math.max(1, seriesPoints.length - 1)) * (w - padX * 2 - 96);
                  const y = padTop + plotH - (d.amount / maxVal) * plotH;
                  return { ...d, x, y };
                });

                const buildCurve = (points: Array<{ x: number; y: number }>) =>
                  points
                    .map((p, i) => {
                      if (i === 0) return `M ${p.x} ${p.y}`;
                      const prev = points[i - 1];
                      const cx = (prev.x + p.x) / 2;
                      return `C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
                    })
                    .join(' ');

                const primaryPath = buildCurve(pts);
                const focusIdx = Math.max(0, pts.length - 1);
                const focusPt = pts[focusIdx];

                const balY = padTop + plotH - (bal / maxVal) * plotH;
                const balPts = pts.map((p, i) => ({
                  x: p.x,
                  y: i === 0 ? padTop + plotH * 0.85 : balY,
                }));
                const balPath = buildCurve(balPts);

                return (
                  <div className="space-y-2">
                    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible">
                      {[0.25, 0.5, 0.75, 1].map((frac) => (
                        <line
                          key={frac}
                          x1={padX}
                          x2={w - padX}
                          y1={padTop + frac * plotH}
                          y2={padTop + frac * plotH}
                          stroke="#F3F4F6"
                          strokeWidth="1"
                        />
                      ))}

                      <line
                        x1={focusPt.x}
                        x2={focusPt.x}
                        y1={padTop - 8}
                        y2={padTop + plotH}
                        stroke="#D1D5DB"
                        strokeDasharray="3 3"
                        strokeWidth="1.2"
                      />

                      <path
                        d={balPath}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />

                      <path
                        d={primaryPath}
                        fill="none"
                        stroke="#7C3AED"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                      />

                      <circle
                        cx={focusPt.x}
                        cy={focusPt.y}
                        r="5"
                        fill="#FFFFFF"
                        stroke="#7C3AED"
                        strokeWidth="3"
                      />

                      <g transform={`translate(${Math.min(focusPt.x - 42, w - 190)}, ${Math.max(2, focusPt.y - 32)})`}>
                        <rect width="88" height="22" rx="11" fill="#111827" />
                        <text
                          x="44"
                          y="14.5"
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="10"
                          fontWeight="700"
                        >
                          {formatMoney(focusPt.amount)}
                        </text>
                      </g>

                      <g transform={`translate(${w - 92}, ${Math.max(padTop, focusPt.y - 12)})`}>
                        <rect width="84" height="24" rx="12" fill="#7C3AED" />
                        <text x="42" y="15.5" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="600">
                          Collected
                        </text>
                      </g>
                      <g transform={`translate(${w - 92}, ${Math.min(padTop + plotH - 22, Math.max(padTop + 30, balY - 12))})`}>
                        <rect width="84" height="24" rx="12" fill="#F59E0B" />
                        <text x="42" y="15.5" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="600">
                          Outstanding
                        </text>
                      </g>
                    </svg>

                    <div className="flex items-center justify-between px-4 pr-24 text-[11px] font-medium text-[var(--krakye-muted)]">
                      {pts.map((p) => (
                        <span key={p.day}>{p.label}</span>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Bottom-Left (6 cols): Details-style Student Account Standing Stream */}
            <div className="lg:col-span-6 bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-xs flex flex-col justify-between gap-5">
              {(() => {
                const totalStudents = Math.max(1, studentStanding.totalStudents);
                const clearedCount = studentStanding.clearedCount;
                const partialCount = studentStanding.partialCount;
                const unpaidCount = studentStanding.unpaidCount;
                const clearedPct = Math.round((clearedCount / totalStudents) * 100);
                const partialPct = Math.round((partialCount / totalStudents) * 100);
                const unpaidPct = Math.round((unpaidCount / totalStudents) * 100);

                // Symmetric stream ribbon heights at 3 stages
                const midY = 70;
                const h1 = Math.max(10, (clearedPct / 100) * 44);
                const h2 = Math.max(12, ((clearedPct + partialPct) / 100) * 50);
                const h3 = Math.max(8, ((100 - unpaidPct * 0.4) / 100) * 42);

                const topOuter = `M 0 ${midY - 14} C 60 ${midY - 14}, 70 ${midY - h1}, 120 ${midY - h1} C 190 ${midY - h1}, 210 ${midY - h2}, 280 ${midY - h2} C 350 ${midY - h2}, 380 ${midY - h3}, 480 ${midY - h3}`;
                const botOuter = `L 480 ${midY + h3} C 380 ${midY + h3}, 350 ${midY + h2}, 280 ${midY + h2} C 210 ${midY + h2}, 190 ${midY + h1}, 120 ${midY + h1} C 70 ${midY + h1}, 60 ${midY + 14}, 0 ${midY + 14} Z`;
                const outerRibbon = `${topOuter} ${botOuter}`;

                const topInner = `M 0 ${midY - 7} C 60 ${midY - 7}, 70 ${midY - h1 * 0.55}, 120 ${midY - h1 * 0.55} C 190 ${midY - h1 * 0.55}, 210 ${midY - h2 * 0.6}, 280 ${midY - h2 * 0.6} C 350 ${midY - h2 * 0.6}, 380 ${midY - h3 * 0.55}, 480 ${midY - h3 * 0.55}`;
                const botInner = `L 480 ${midY + h3 * 0.55} C 380 ${midY + h3 * 0.55}, 350 ${midY + h2 * 0.6}, 280 ${midY + h2 * 0.6} C 210 ${midY + h2 * 0.6}, 190 ${midY + h1 * 0.55}, 120 ${midY + h1 * 0.55} C 70 ${midY + h1 * 0.55}, 60 ${midY + 7}, 0 ${midY + 7} Z`;
                const innerRibbon = `${topInner} ${botInner}`;

                return (
                  <>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                          Student Account Standing
                        </h3>
                        <div className="mt-3 flex flex-wrap items-center gap-6">
                          <div>
                            <p className="text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                              {clearedPct}%
                            </p>
                            <p className="text-[11px] text-[var(--krakye-muted)]">
                              Cleared ({clearedCount})
                            </p>
                          </div>
                          <div>
                            <p className="text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                              {partialPct}%
                            </p>
                            <p className="text-[11px] text-[var(--krakye-muted)]">
                              Partial ({partialCount})
                            </p>
                          </div>
                          <div>
                            <p className="text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                              {unpaidPct}%
                            </p>
                            <p className="text-[11px] text-[var(--krakye-muted)]">
                              Unpaid ({unpaidCount})
                            </p>
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] text-xs font-bold tabular-nums shrink-0">
                        {studentStanding.totalStudents} students
                      </span>
                    </div>

                    <svg viewBox="0 0 480 140" className="w-full h-36 overflow-visible">
                      <path d={outerRibbon} fill="#C4B5FD" opacity="0.55" />
                      <path d={innerRibbon} fill="#7C3AED" opacity="0.85" />

                      {[
                        { x: 100, top: `${clearedPct}%`, bot: `${clearedCount} cleared`, active: false },
                        { x: 250, top: `${collectionPct}%`, bot: `${partialCount} partial`, active: true },
                        { x: 400, top: `${unpaidPct}%`, bot: `${unpaidCount} owing`, active: false },
                      ].map((m) => (
                        <g key={m.x}>
                          <line
                            x1={m.x}
                            x2={m.x}
                            y1={24}
                            y2={116}
                            stroke="#9CA3AF"
                            strokeDasharray="3 3"
                            strokeWidth="1"
                          />
                          <g transform={`translate(${m.x - 24}, 4)`}>
                            <rect
                              width="48"
                              height="20"
                              rx="10"
                              fill={m.active ? '#111827' : '#F3F4F6'}
                            />
                            <text
                              x="24"
                              y="13.5"
                              textAnchor="middle"
                              fill={m.active ? '#FFFFFF' : '#374151'}
                              fontSize="10"
                              fontWeight="700"
                            >
                              {m.top}
                            </text>
                          </g>
                          <g transform={`translate(${m.x - 28}, 116)`}>
                            <rect width="56" height="20" rx="10" fill="#F3F4F6" />
                            <text
                              x="28"
                              y="13.5"
                              textAnchor="middle"
                              fill="#4B5563"
                              fontSize="9.5"
                              fontWeight="600"
                            >
                              {m.bot}
                            </text>
                          </g>
                        </g>
                      ))}
                    </svg>
                  </>
                );
              })()}
            </div>

            {/* Bottom-Right (6 cols): Fee Items & Payment Channels */}
            <div className="lg:col-span-6 bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-xs flex flex-col justify-between gap-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[var(--krakye-text)]">
                    Fee Items &amp; Payment Channels
                  </h3>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    Top billed categories and how parents pay
                  </p>
                </div>
                <span className="text-xs font-medium text-[var(--krakye-muted)]">
                  {feeStructureData.length} active
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Billed by Fee Item */}
                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--krakye-muted)]">
                    Billed by Fee Item
                  </p>
                  {feeStructureData.length === 0 ? (
                    <p className="text-xs text-[var(--krakye-muted)]">
                      No billed fee items yet.
                    </p>
                  ) : (
                    feeStructureData.slice(0, 4).map((f) => (
                      <div key={f.name} className="space-y-1" title={formatMoney(f.billed)}>
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-semibold text-[var(--krakye-text)] truncate">
                            {f.name}
                          </span>
                          <span className="text-[var(--krakye-muted)] tabular-nums shrink-0">
                            {f.pct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F3F4F6] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#7C3AED] transition-all"
                            style={{ width: `${Math.max(4, f.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Payment Channels */}
                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--krakye-muted)]">
                    By Channel
                  </p>
                  {paymentMethodData.length === 0 ? (
                    <p className="text-xs text-[var(--krakye-muted)]">
                      No payments recorded yet.
                    </p>
                  ) : (
                    <>
                      <div className="h-3 rounded-full bg-[#F3F4F6] overflow-hidden flex gap-0.5">
                        {paymentMethodData.map((m, idx) => {
                          const colors = ['#7C3AED', '#F59E0B', '#C4B5FD', '#10B981', '#6B7280'];
                          return (
                            <div
                              key={m.method}
                              style={{
                                width: `${Math.max(4, m.pct)}%`,
                                backgroundColor: colors[idx % colors.length],
                              }}
                              className="h-full first:rounded-l-full last:rounded-r-full"
                            />
                          );
                        })}
                      </div>
                      <div className="space-y-2 pt-1 text-xs">
                        {paymentMethodData.slice(0, 4).map((m, idx) => {
                          const colors = ['#7C3AED', '#F59E0B', '#C4B5FD', '#10B981', '#6B7280'];
                          return (
                            <div key={m.method} className="flex items-center gap-2">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: colors[idx % colors.length] }}
                              />
                              <span className="text-[var(--krakye-muted)] truncate">{m.label}</span>
                              <span className="flex-1 border-b border-dotted border-gray-200" />
                              <span className="font-semibold text-[var(--krakye-text)] tabular-nums shrink-0">
                                {m.pct}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : activeTab === 'structures' ? (
          structures.length === 0 ? (
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 text-center py-16">
              <Layers className="w-10 h-10 mx-auto text-gray-300 mb-3" />
              <p className="text-sm text-gray-500 font-medium">No fee items yet</p>
              <p className="text-xs text-gray-400 mt-1">
                Create a fee item (e.g. Term 1 Tuition for Grade 1, PTA Polytank Levy for All, or a student charge)
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-gray-200/70 bg-white">
              <div className="hidden grid-cols-[2.5rem_1.5fr_0.9fr_1.1fr_0.9fr_0.75fr_0.9fr_8rem] items-center gap-3 bg-gray-50/90 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400 xl:grid">
                <span>#</span>
                <span>Fee Item</span>
                <span>Grade / Scope</span>
                <span>Year / Term</span>
                <span>Due Date</span>
                <span>Status</span>
                <span>Amount</span>
                <span className="text-right">Actions</span>
              </div>
              {structures.map((s, index) => {
                const scopeDisplay =
                  s.scope === 'grade_level'
                    ? (s.gradeLevelId ? gradeMap.get(s.gradeLevelId) : undefined) ?? 'Grade Level'
                    : s.scope === 'school_wide'
                      ? 'All Grades'
                      : 'Single Student';
                const yearLabel = yearMap.get(s.academicYearId) ?? '—';
                const termLabel = s.termId
                  ? terms.find((t) => t._id === s.termId)?.name
                  : undefined;

                return (
                  <div
                    key={s._id}
                    className="grid grid-cols-1 items-start gap-3 border-t border-gray-100 px-4 py-3.5 transition-colors hover:bg-[var(--krakye-tint)]/35 xl:grid-cols-[2.5rem_1.5fr_0.9fr_1.1fr_0.9fr_0.75fr_0.9fr_8rem] xl:items-center"
                  >
                    <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500 xl:flex">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 xl:hidden">
                        Fee Item
                      </span>
                      <p className="truncate text-sm font-semibold text-gray-900">{s.name}</p>
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 xl:hidden">
                        Grade / Scope
                      </span>
                      <span className="inline-flex rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--krakye-purple)]">
                        {scopeDisplay}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 xl:hidden">
                        Year / Term
                      </span>
                      <p className="truncate text-xs font-medium text-gray-800">{yearLabel}</p>
                      {termLabel && (
                        <p className="truncate text-[11px] text-[var(--krakye-muted)]">{termLabel}</p>
                      )}
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 xl:hidden">
                        Due Date
                      </span>
                      <p className="text-xs text-gray-600">
                        {s.dueDate ? formatDate(s.dueDate) : '—'}
                      </p>
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 xl:hidden">
                        Status
                      </span>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          s.status === 'published'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {s.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <div>
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400 xl:hidden">
                        Amount
                      </span>
                      <p className="text-sm font-bold tabular-nums text-gray-900">
                        {formatMoney(s.totalAmount, s.currency)}
                      </p>
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingStructureTarget(s)}
                        disabled={busyId === s._id}
                        aria-label={`Edit ${s.name}`}
                        className="group/btn relative p-2 text-gray-500 hover:bg-purple-50 hover:text-purple-700 disabled:opacity-50 rounded-full transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                        <span
                          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[var(--krakye-purple)] px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-75 group-hover/btn:opacity-100 z-20 ${
                            index === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                          }`}
                        >
                          Edit
                        </span>
                        <span
                          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[var(--krakye-purple)] px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-75 group-hover/btn:opacity-100 z-20 ${
                            index === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                          }`}
                        >
                          Edit
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteStructureTarget(s)}
                        disabled={busyId === s._id}
                        aria-label={`Delete ${s.name}`}
                        className="group/btn relative p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 rounded-full transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span
                          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[var(--krakye-purple)] px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-75 group-hover/btn:opacity-100 z-20 ${
                            index === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                          }`}
                        >
                          Delete
                        </span>
                        <span
                          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[var(--krakye-purple)] px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-75 group-hover/btn:opacity-100 z-20 ${
                            index === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                          }`}
                        >
                          Delete
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGenerateInvoices(s)}
                        disabled={busyId === s._id}
                        aria-label={s.status === 'published' ? `Bill students for ${s.name}` : `Publish and bill ${s.name}`}
                        className="group/btn relative p-2 text-purple-600 hover:bg-purple-50 hover:text-purple-700 disabled:opacity-50 rounded-full transition-colors cursor-pointer"
                      >
                        {busyId === s._id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        <span
                          className={`pointer-events-none absolute right-0 whitespace-nowrap rounded-lg bg-[var(--krakye-purple)] px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-75 group-hover/btn:opacity-100 z-20 ${
                            index === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                          }`}
                        >
                          {s.status === 'published' ? 'Bill Students' : 'Publish & Bill'}
                        </span>
                        <span
                          className={`pointer-events-none absolute right-0 whitespace-nowrap rounded-lg bg-[var(--krakye-purple)] px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-75 group-hover/btn:opacity-100 z-20 ${
                            index === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                          }`}
                        >
                          {s.status === 'published' ? 'Bill Students' : 'Publish & Bill'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : activeTab === 'students' ? (
          <div className="grid gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]">
            <section className="space-y-4 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
              <div>
                <h3 className="text-sm font-bold text-gray-900">Find a Student</h3>
                <p className="mt-1 text-xs text-gray-500">
                  Search by name or student number. Filter by current class if helpful.
                </p>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={studentSearchQuery}
                  onChange={(event) => setStudentSearchQuery(event.target.value)}
                  placeholder="Search all students by name or number"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-600">
                  Current Class (optional)
                </label>
                <StyledSelect
                  value={classSectionId}
                  onChange={(event) => {
                    setClassSectionId(event.target.value);
                    setSelectedStudentId('');
                  }}
                  disabled={loadingClasses}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm disabled:opacity-60"
                >
                  <option value="">{loadingClasses ? 'Loading classes…' : 'All Classes'}</option>
                  {classes.map((classSection) => (
                    <option key={classSection._id} value={classSection._id}>
                      {classSection.name}
                    </option>
                  ))}
                </StyledSelect>
                {classSectionId && rosterError && (
                  <p className="mt-2 text-xs text-red-600">{rosterError}</p>
                )}
              </div>

              <div className="max-h-[28rem] divide-y divide-gray-100 overflow-y-auto rounded-2xl border border-gray-100">
                {directoryStudentsLoading ? (
                  <div className="flex items-center justify-center gap-2 p-6 text-xs text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading students…
                  </div>
                ) : directoryStudentsError ? (
                  <div className="space-y-2 p-6 text-center">
                    <p className="text-xs text-red-600">{directoryStudentsError}</p>
                    <button
                      type="button"
                      onClick={() => setStudentSearchReloadKey((key) => key + 1)}
                      className="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-200"
                    >
                      Retry
                    </button>
                  </div>
                ) : classSectionId && loadingStudents ? (
                  <div className="flex items-center justify-center gap-2 p-6 text-xs text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading current class…
                  </div>
                ) : classSectionId && rosterError ? (
                  <p className="p-6 text-center text-xs text-red-600">
                    Could not filter students by this class.
                  </p>
                ) : !studentSearchQuery.trim() ? (
                  <p className="p-6 text-center text-xs text-gray-500">
                    Enter a student name or number to search.
                  </p>
                ) : filteredStudents.length === 0 ? (
                  <p className="p-6 text-center text-xs text-gray-500">
                    No students match your search{classSectionId ? ' in this class' : ''}.
                  </p>
                ) : (
                  filteredStudents.map((student) => (
                    <button
                      key={student._id}
                      type="button"
                      onClick={() => {
                        setSelectedStudentId(student._id);
                      }}
                      className={`w-full px-4 py-3 text-left transition hover:bg-purple-50 ${
                        selectedStudentId === student._id ? 'bg-purple-50' : 'bg-white'
                      }`}
                    >
                      <span className="block text-sm font-semibold text-gray-900">
                        {student.firstName} {student.lastName}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500">{student.studentNumber}</span>
                    </button>
                  ))
                )}
              </div>
            </section>

            <section className="min-w-0 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
              {!selectedStudent ? (
                <div className="flex min-h-64 flex-col items-center justify-center text-center">
                  <Users className="mb-3 h-9 w-9 text-gray-300" />
                  <p className="text-sm font-semibold text-gray-700">Select a student to view their account</p>
                  <p className="mt-1 text-xs text-gray-500">
                    Bills and arrears from all academic years will be included.
                  </p>
                </div>
              ) : (
                <StudentFeeAccount
                  key={selectedStudent._id}
                  student={selectedStudent}
                  className={classes.find((item) => item._id === classSectionId)?.name}
                  years={years}
                  terms={terms}
                  refreshKey={studentAccountRefreshKey}
                  onChanged={() => void loadAll()}
                />
              )}
            </section>
          </div>
        ) : (
          /* Recent Payments Tab */
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-4 py-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-800">Recent Payments</h3>
                <p className="mt-1 text-xs text-gray-500">
                  Payments are recorded on the student account, not against individual bills.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--krakye-purple-deep)]"
              >
                <Wallet className="h-3.5 w-3.5" />
                Select Student
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 px-4 py-4">
              <label className="flex items-center gap-2 text-xs text-gray-600">
                Show
                <StyledSelect
                  value={recentPaymentsPageSize}
                  onChange={(event) => {
                    setRecentPaymentsPageSize(Number(event.target.value));
                    setRecentPaymentsPage(1);
                  }}
                  className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs"
                  aria-label="Recent payments rows per page"
                >
                  {[10, 25, 50].map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </StyledSelect>
                entries
              </label>
              <label className="ml-auto flex items-center gap-2 text-xs text-gray-600">
                Search:
                <span className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                  <input
                    value={recentPaymentsSearch}
                    onChange={(event) => {
                      setRecentPaymentsSearch(event.target.value);
                      setRecentPaymentsPage(1);
                    }}
                    className="w-44 rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs"
                    aria-label="Search recent payments"
                  />
                </span>
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                <thead className="bg-gray-50 text-gray-700">
                  <tr>
                    <th className="border border-gray-200 px-3 py-3 font-semibold">No.</th>
                    <th className="border border-gray-200 px-3 py-3 font-semibold">Transaction Date</th>
                    <th className="border border-gray-200 px-3 py-3 font-semibold">Student</th>
                    <th className="border border-gray-200 px-3 py-3 font-semibold">Description</th>
                    <th className="border border-gray-200 px-3 py-3 font-semibold">Amount</th>
                    <th className="border border-gray-200 px-3 py-3 font-semibold">Payment Method</th>
                    <th className="border border-gray-200 px-3 py-3 font-semibold">Status</th>
                    <th className="border border-gray-200 px-3 py-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRecentPayments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="border border-gray-200 px-4 py-10 text-center text-gray-500">
                        {filteredRecentPayments.length === 0 && (summary?.recentPayments.length ?? 0) > 0
                          ? 'No payments match your search.'
                          : 'No payments recorded yet.'}
                      </td>
                    </tr>
                  ) : (
                    visibleRecentPayments.map((payment, index) => {
                      const { name, number } = getStudentName(payment.studentId);
                      const timestamp = new Date(payment.paidAt);
                      return (
                        <tr
                          key={payment._id}
                          className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50/70'}
                        >
                          <td className="border border-gray-200 px-3 py-3 text-gray-700">
                            {(currentRecentPaymentsPage - 1) * recentPaymentsPageSize + index + 1}
                          </td>
                          <td className="whitespace-nowrap border border-gray-200 px-3 py-3 text-gray-700">
                            {timestamp.toLocaleString('en-GB', {
                              day: 'numeric',
                              month: 'numeric',
                              year: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="border border-gray-200 px-3 py-3 text-gray-700">
                            <span className="font-medium">{name}</span>
                            {number && <span className="ml-1 text-gray-500">({number})</span>}
                          </td>
                          <td className="border border-gray-200 px-3 py-3 text-gray-700">
                            <span className="font-medium">{payment.notes || 'No description provided'}</span>
                            <span className="mt-0.5 block text-[10px] text-gray-500">{payment.receiptNumber}</span>
                          </td>
                          <td className="whitespace-nowrap border border-gray-200 px-3 py-3 font-medium tabular-nums text-gray-800">
                            {formatMoney(payment.amount, payment.currency)}
                          </td>
                          <td className="border border-gray-200 px-3 py-3 text-gray-700">
                            {PAYMENT_METHOD_LABELS[payment.method]}
                          </td>
                          <td className="border border-gray-200 px-3 py-3">
                            <span className="rounded bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">
                              Success
                            </span>
                          </td>
                          <td className="border border-gray-200 px-3 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                setReceiptTarget({
                                  receiptNumber: payment.receiptNumber,
                                  amount: payment.amount,
                                  currency: payment.currency ?? 'GHS',
                                  method: payment.method,
                                  reference: payment.reference,
                                  notes: payment.notes,
                                  paidAt: payment.paidAt,
                                  studentName: name,
                                  studentNumber: number,
                                })
                              }
                              className="whitespace-nowrap rounded-full bg-purple-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-purple-800"
                            >
                              <Receipt className="mr-1 inline h-3 w-3" />
                              View Receipt
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-gray-600">
              <span>
                Showing {filteredRecentPayments.length === 0 ? 0 : (currentRecentPaymentsPage - 1) * recentPaymentsPageSize + 1}
                {' '}to {Math.min(currentRecentPaymentsPage * recentPaymentsPageSize, filteredRecentPayments.length)}
                {' '}of {filteredRecentPayments.length} entries
              </span>
              <div className="flex items-center">
                <button
                  type="button"
                  disabled={currentRecentPaymentsPage <= 1}
                  onClick={() => setRecentPaymentsPage(currentRecentPaymentsPage - 1)}
                  className="rounded-l-md border border-gray-200 px-3 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
                >
                  Previous
                </button>
                <span className="border-y border-gray-200 bg-purple-700 px-3 py-2 font-semibold text-white">
                  {currentRecentPaymentsPage}
                </span>
                <button
                  type="button"
                  disabled={currentRecentPaymentsPage >= recentPaymentsPageCount}
                  onClick={() => setRecentPaymentsPage(currentRecentPaymentsPage + 1)}
                  className="rounded-r-md border border-gray-200 px-3 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Create Fee Structure Modal */}
      {showCreateStructure && (
        <CreateFeeStructureModal
          years={years}
          terms={terms}
          grades={grades}
          onClose={() => setShowCreateStructure(false)}
          onCreated={async () => {
            setShowCreateStructure(false);
            showSuccess('Fee structure created.');
            await loadAll();
          }}
          onError={showError}
        />
      )}

      {editingStructureTarget && (
        <EditFeeStructureModal
          structure={editingStructureTarget}
          onClose={() => setEditingStructureTarget(null)}
          onSaved={async () => {
            setEditingStructureTarget(null);
            showSuccess('Fee item and its issued bills were updated.');
            await loadAll();
            setStudentAccountRefreshKey((key) => key + 1);
          }}
          onError={showError}
        />
      )}

      {/* Ad-hoc Student Invoice Modal */}
      {showAdHocInvoice && (
        <CreateAdHocInvoiceModal
          years={years}
          terms={terms}
          onClose={() => setShowAdHocInvoice(false)}
          onCreated={async () => {
            setShowAdHocInvoice(false);
            showSuccess('Student invoice created.');
            await loadAll();
            setStudentAccountRefreshKey((key) => key + 1);
          }}
          onError={showError}
        />
      )}

      {receiptTarget && (
        <StudentPaymentReceiptModal
          payment={receiptTarget}
          schoolName={bootstrap?.school.name ?? 'School'}
          crestUrl={bootstrap?.school.crestUrl}
          studentName={receiptTarget.studentName}
          studentNumber={receiptTarget.studentNumber}
          onDownload={() => void handleDownloadReceiptPdf()}
          isDownloading={downloadingDocumentId === 'receipt'}
          onClose={() => setReceiptTarget(null)}
        />
      )}

      {/* Confirm Delete Fee Item */}
      <ConfirmModal
        open={Boolean(deleteStructureTarget)}
        title="Delete Fee Item"
        description={`Delete "${deleteStructureTarget?.name}"? Existing student bills will remain unchanged, but this item will no longer be available for future billing.`}
        confirmLabel="Delete"
        busy={Boolean(busyId)}
        onCancel={() => setDeleteStructureTarget(null)}
        onConfirm={() => void handleDeleteStructure()}
      />

    </div>
  );
}

// ─── Modals ───────────────────────────────────────────────────────────────────

function CreateFeeStructureModal({
  years,
  terms,
  grades,
  onClose,
  onCreated,
  onError,
}: {
  years: AcademicYear[];
  terms: Term[];
  grades: GradeLevel[];
  onClose: () => void;
  onCreated: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [academicYearId, setAcademicYearId] = useState(years[0]?._id ?? '');
  const [termId, setTermId] = useState('');
  const [scope, setScope] = useState<FeeScope>('grade_level');
  const [gradeLevelId, setGradeLevelId] = useState(grades[0]?._id ?? '');
  const [studentId, setStudentId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const {
    classes: studentClasses,
    classSectionId,
    setClassSectionId,
    students: classStudents,
    loadingClasses,
    loadingStudents: loadingClassStudents,
    error: classRosterError,
  } = useClassRosterOptions(academicYearId);

  const filteredTerms = terms.filter((t) => !academicYearId || t.academicYearId === academicYearId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSubmitting(true);
    try {
      await createFeeStructure(token, {
        name: name.trim(),
        amount: Number(amount) || 0,
        academicYearId,
        termId: termId || undefined,
        scope,
        gradeLevelId: scope === 'grade_level' ? gradeLevelId : undefined,
        studentId: scope === 'student' ? studentId : undefined,
        dueDate: dueDate || undefined,
      });
      await onCreated();
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">New Fee Item</h2>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-gray-600 mb-1">Fee Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Tuition, PTA Polytank Levy, ICT Lab"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Amount</label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Applies To (Scope)</label>
            <StyledSelect
              value={scope}
              onChange={(e) => setScope(e.target.value as FeeScope)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            >
              <option value="grade_level">Grade Level (all students in a grade)</option>
              <option value="school_wide">School-Wide (every enrolled student)</option>
              <option value="student">Single Student (individual charge)</option>
            </StyledSelect>
          </div>

          {scope === 'grade_level' && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Grade Level</label>
              <StyledSelect
                required
                value={gradeLevelId}
                onChange={(e) => setGradeLevelId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {grades.map((g) => (
                  <option key={g._id} value={g._id}>
                    {g.name}
                  </option>
                ))}
              </StyledSelect>
            </div>
          )}

          {scope === 'student' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Class</label>
                <StyledSelect
                  required
                  value={classSectionId}
                  onChange={(e) => {
                    setClassSectionId(e.target.value);
                    setStudentId('');
                  }}
                  disabled={loadingClasses || studentClasses.length === 0}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm disabled:opacity-60"
                >
                  <option value="">
                    {loadingClasses ? 'Loading classes...' : studentClasses.length ? 'Choose class...' : 'No classes available'}
                  </option>
                  {studentClasses.map((classSection) => (
                    <option key={classSection._id} value={classSection._id}>{classSection.name}</option>
                  ))}
                </StyledSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Student</label>
                <StyledSelect
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  disabled={!classSectionId || loadingClassStudents}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm disabled:opacity-60"
                >
                  <option value="">
                    {!classSectionId ? 'Choose a class first...' : loadingClassStudents ? 'Loading students...' : classStudents.length ? 'Choose student...' : 'No enrolled students'}
                  </option>
                  {classStudents.map((student) => (
                    <option key={student._id} value={student._id}>
                      {student.firstName} {student.lastName} ({student.studentNumber})
                    </option>
                  ))}
                </StyledSelect>
              </div>
              {classRosterError ? <p className="text-xs text-red-600">{classRosterError}</p> : null}
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Academic Year</label>
              <StyledSelect
                required
                value={academicYearId}
                onChange={(e) => {
                  setAcademicYearId(e.target.value);
                  setClassSectionId('');
                  setStudentId('');
                }}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {years.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name}
                  </option>
                ))}
              </StyledSelect>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Term (optional)
              </label>
              <StyledSelect
                value={termId}
                onChange={(e) => setTermId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                <option value="">Full Year</option>
                {filteredTerms.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </StyledSelect>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Due Date (optional)
            </label>
            <DatePicker value={dueDate} onChange={setDueDate} placeholder="Select due date" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-full"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-semibold rounded-full"
            >
              {submitting ? 'Creating…' : 'Create Fee Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditFeeStructureModal({
  structure,
  onClose,
  onSaved,
  onError,
}: {
  structure: FeeStructure;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [name, setName] = useState(structure.name);
  const [items, setItems] = useState(
    structure.items.map((item) => ({ label: item.label, amount: String(item.amount) })),
  );
  const [dueDate, setDueDate] = useState(structure.dueDate?.slice(0, 10) ?? '');
  const [submitting, setSubmitting] = useState(false);
  const totalAmount = items.reduce((total, item) => total + (Number(item.amount) || 0), 0);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSubmitting(true);
    try {
      await updateFeeStructure(token, structure._id, {
        name: name.trim(),
        items: items.map((item) => ({ label: item.label.trim(), amount: Number(item.amount) })),
        dueDate: dueDate || null,
      });
      await onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl bg-white p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Edit Fee Item</h2>
            <p className="mt-1 text-xs text-gray-500">
              {SCOPE_LABELS[structure.scope]} · {structure.status}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-gray-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Saving updates already-issued, non-cancelled bills from this fee item. Recorded payments are kept.
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-600">Fee Item Name</label>
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-gray-600">Bill Details</label>
              <button
                type="button"
                onClick={() => setItems((current) => [...current, { label: '', amount: '' }])}
                className="rounded-full bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-100"
              >
                Add line item
              </button>
            </div>
            {items.map((item, index) => (
              <div key={index} className="grid grid-cols-[minmax(0,1fr)_8rem_auto] gap-2">
                <input
                  required
                  aria-label={`Bill detail ${index + 1}`}
                  value={item.label}
                  onChange={(event) =>
                    setItems((current) =>
                      current.map((entry, entryIndex) =>
                        entryIndex === index ? { ...entry, label: event.target.value } : entry,
                      ),
                    )
                  }
                  placeholder="Description"
                  className="min-w-0 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="number"
                  min={0}
                  step="0.01"
                  aria-label={`Amount for bill detail ${index + 1}`}
                  value={item.amount}
                  onChange={(event) =>
                    setItems((current) =>
                      current.map((entry, entryIndex) =>
                        entryIndex === index ? { ...entry, amount: event.target.value } : entry,
                      ),
                    )
                  }
                  placeholder="0.00"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={items.length === 1}
                  onClick={() => setItems((current) => current.filter((_, entryIndex) => entryIndex !== index))}
                  aria-label={`Remove bill detail ${index + 1}`}
                  className="rounded-full p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <p className="text-right text-xs font-semibold text-gray-600">
              Total: {formatMoney(totalAmount, structure.currency)}
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-600">Due Date (optional)</label>
            <DatePicker value={dueDate} onChange={setDueDate} placeholder="Select due date" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-full bg-purple-600 px-5 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
            >
              {submitting ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CreateAdHocInvoiceModal({
  years,
  terms,
  onClose,
  onCreated,
  onError,
}: {
  years: AcademicYear[];
  terms: Term[];
  onClose: () => void;
  onCreated: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [studentId, setStudentId] = useState('');
  const [academicYearId, setAcademicYearId] = useState(years[0]?._id ?? '');
  const [termId, setTermId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [items, setItems] = useState<FeeItem[]>([{ label: 'Damaged Property / Charge', amount: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [discountReason, setDiscountReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const {
    classes: studentClasses,
    classSectionId,
    setClassSectionId,
    students: classStudents,
    loadingClasses,
    loadingStudents: loadingClassStudents,
    error: classRosterError,
  } = useClassRosterOptions(academicYearId);

  const filteredTerms = terms.filter((t) => !academicYearId || t.academicYearId === academicYearId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSubmitting(true);
    try {
      await createInvoice(token, {
        studentId,
        academicYearId,
        termId: termId || undefined,
        dueDate: dueDate || undefined,
        items: items.map((i) => ({ label: i.label.trim(), amount: Number(i.amount) || 0 })),
        discount: discount > 0 ? discount : undefined,
        discountReason: discountReason.trim() || undefined,
      });
      await onCreated();
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Bill Individual Student</h2>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Class</label>
            <StyledSelect
              required
              value={classSectionId}
              onChange={(e) => {
                setClassSectionId(e.target.value);
                setStudentId('');
              }}
              disabled={loadingClasses || studentClasses.length === 0}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            >
              <option value="">
                {loadingClasses ? 'Loading classes...' : studentClasses.length ? 'Choose class...' : 'No classes available'}
              </option>
              {studentClasses.map((classSection) => (
                <option key={classSection._id} value={classSection._id}>{classSection.name}</option>
              ))}
            </StyledSelect>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Student</label>
            <StyledSelect
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              disabled={!classSectionId || loadingClassStudents}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm disabled:opacity-60"
            >
              <option value="">
                {!classSectionId ? 'Choose a class first...' : loadingClassStudents ? 'Loading students...' : classStudents.length ? 'Choose student...' : 'No enrolled students'}
              </option>
              {classStudents.map((student) => (
                <option key={student._id} value={student._id}>
                  {student.firstName} {student.lastName} ({student.studentNumber})
                </option>
              ))}
            </StyledSelect>
          </div>
          {classRosterError ? <p className="text-xs text-red-600">{classRosterError}</p> : null}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Academic Year</label>
              <StyledSelect
                required
                value={academicYearId}
                onChange={(e) => {
                  setAcademicYearId(e.target.value);
                  setClassSectionId('');
                  setStudentId('');
                }}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {years.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name}
                  </option>
                ))}
              </StyledSelect>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Term</label>
              <StyledSelect
                value={termId}
                onChange={(e) => setTermId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                <option value="">Optional</option>
                {filteredTerms.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </StyledSelect>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-gray-600">Charges</label>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, { label: '', amount: 0 }])}
                className="text-xs font-semibold text-purple-600 hover:text-purple-700"
              >
                + Add Charge
              </button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  required
                  value={item.label}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it)),
                    )
                  }
                  placeholder="Charge description"
                  className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
                />
                <input
                  required
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.amount}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((it, i) =>
                        i === idx ? { ...it, amount: Number(e.target.value) } : it,
                      ),
                    )
                  }
                  className="w-28 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Discount / Waiver (optional)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value))}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Due Date</label>
              <DatePicker value={dueDate} onChange={setDueDate} placeholder="Select due date" />
            </div>
          </div>

          {discount > 0 && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Waiver Reason
              </label>
              <input
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
                placeholder="e.g. Scholarship"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-full"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-semibold rounded-full"
            >
              {submitting ? 'Issuing…' : 'Issue Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

