'use client';

import {
  AlertCircle,
  BadgePercent,
  Ban,
  BarChart3,
  CheckCircle2,
  CreditCard,
  FileText,
  Layers,
  Loader2,
  Plus,
  Receipt,
  Search,
  Send,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { DatePicker } from '@/components/date-picker';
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
  getInvoiceDetail,
  getInvoices,
  getStudents,
  getTerms,
  recordPayment,
  updateInvoice,
  type AcademicYear,
  type FeeItem,
  type FeeScope,
  type FeeStructure,
  type GradeLevel,
  type Invoice,
  type InvoiceStatus,
  type Payment,
  type PaymentMethod,
  type SchoolFeeSummary,
  type Student,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

type FeesTab = 'overview' | 'structures' | 'invoices' | 'payments';

const SCOPE_LABELS: Record<FeeScope, string> = {
  grade_level: 'Grade Level',
  school_wide: 'School-Wide',
  student: 'Single Student',
};

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  mobile_money: 'Mobile Money',
  bank_transfer: 'Bank Transfer',
  card: 'Card',
  other: 'Other',
};

const STATUS_STYLES: Record<InvoiceStatus, string> = {
  unpaid: 'bg-red-50 text-red-700 border-red-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  waived: 'bg-blue-50 text-blue-700 border-blue-200',
  cancelled: 'bg-gray-100 text-gray-500 border-gray-200',
};

function formatMoney(amount: number, currency = 'GHS'): string {
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getStudentName(studentRef: Invoice['studentId']): {
  name: string;
  number: string;
} {
  if (typeof studentRef === 'string') {
    return { name: studentRef, number: '' };
  }
  return {
    name: `${studentRef.firstName} ${studentRef.lastName}`,
    number: studentRef.studentNumber,
  };
}

export default function FeesPage() {
  const [activeTab, setActiveTab] = useState<FeesTab>('overview');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Core data
  const [summary, setSummary] = useState<SchoolFeeSummary | null>(null);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [students, setStudents] = useState<Student[]>([]);

  // Filters
  const [filterYearId, setFilterYearId] = useState('');
  const [filterStatus, setFilterStatus] = useState<InvoiceStatus | ''>('');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [showCreateStructure, setShowCreateStructure] = useState(false);
  const [showAdHocInvoice, setShowAdHocInvoice] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null);
  const [discountTarget, setDiscountTarget] = useState<Invoice | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    invoice: Invoice;
    payments: Payment[];
  } | null>(null);
  const [deleteStructureTarget, setDeleteStructureTarget] = useState<FeeStructure | null>(null);
  const [cancelInvoiceTarget, setCancelInvoiceTarget] = useState<Invoice | null>(null);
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
      const [sumRes, strRes, invRes, yrRes, trmRes, grdRes, stuRes] = await Promise.all([
        getFeeSummary(token, filterYearId || undefined),
        getFeeStructures(token, { academicYearId: filterYearId || undefined }),
        getInvoices(token, {
          academicYearId: filterYearId || undefined,
          status: filterStatus || undefined,
        }),
        getAcademicYears(token),
        getTerms(token),
        getGradeLevels(token),
        getStudents(token),
      ]);
      setSummary(sumRes);
      setStructures(strRes.feeStructures);
      setInvoices(invRes.invoices);
      setYears(yrRes.academicYears);
      setTerms(trmRes.terms);
      setGrades(grdRes.gradeLevels);
      setStudents(stuRes.students);
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  }, [filterYearId, filterStatus]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAll());
  }, [loadAll]);

  const yearMap = useMemo(() => new Map(years.map((y) => [y._id, y.name])), [years]);
  const gradeMap = useMemo(() => new Map(grades.map((g) => [g._id, g.name])), [grades]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter((inv) => {
      const { name, number } = getStudentName(inv.studentId);
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        name.toLowerCase().includes(q) ||
        number.toLowerCase().includes(q)
      );
    });
  }, [invoices, searchQuery]);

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
      showSuccess('Fee structure deleted.');
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelInvoice() {
    if (!cancelInvoiceTarget) return;
    const token = getAccessToken();
    if (!token) return;
    setBusyId(cancelInvoiceTarget._id);
    try {
      await updateInvoice(token, cancelInvoiceTarget._id, { status: 'cancelled' });
      setCancelInvoiceTarget(null);
      showSuccess('Invoice cancelled.');
      await loadAll();
    } catch (err) {
      showError(err);
    } finally {
      setBusyId(null);
    }
  }

  async function handleOpenDetail(inv: Invoice) {
    const token = getAccessToken();
    if (!token) return;
    setBusyId(inv._id);
    try {
      const res = await getInvoiceDetail(token, inv._id);
      setDetailTarget(res);
    } catch (err) {
      showError(err);
    } finally {
      setBusyId(null);
    }
  }

  const totals = summary?.totals;
  const totalInvoices =
    (totals?.unpaidCount ?? 0) +
    (totals?.partialCount ?? 0) +
    (totals?.paidCount ?? 0) +
    (totals?.waivedCount ?? 0);
  const netCollectable = Math.max(0, (totals?.totalBilled ?? 0) - (totals?.totalDiscount ?? 0));
  const collectionPct =
    netCollectable > 0
      ? Math.min(100, Math.round(((totals?.totalPaid ?? 0) / netCollectable) * 100))
      : 0;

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
    const byStruct = new Map<string, { name: string; collected: number; balance: number }>();
    for (const inv of invoices) {
      const key = inv.feeStructureId ?? 'custom';
      const name = inv.feeStructureId ? (structMap.get(inv.feeStructureId) ?? 'Fee Item') : 'Custom / Ad-hoc';
      const curr = byStruct.get(key) ?? { name, collected: 0, balance: 0 };
      curr.collected += inv.paidAmount;
      curr.balance += inv.balance;
      byStruct.set(key, curr);
    }
    return Array.from(byStruct.values())
      .sort((a, b) => b.collected + b.balance - (a.collected + a.balance))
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

  const payableInvoices = useMemo(
    () => invoices.filter((i) => i.balance > 0 && i.status !== 'paid' && i.status !== 'waived'),
    [invoices],
  );

  return (
    <div className="w-full space-y-6">
      {/* Top Hero Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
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
              Manage fee items, student invoices, waivers, and manual payments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
            <select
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
            </select>

            <button
              type="button"
              disabled={payableInvoices.length === 0}
              onClick={() => payableInvoices[0] && setPaymentTarget(payableInvoices[0])}
              title={
                payableInvoices.length === 0
                  ? 'No unpaid or partial invoices to pay'
                  : 'Record a fee payment'
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 disabled:opacity-50 text-xs font-semibold transition cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              Record Payment
            </button>

            <button
              type="button"
              onClick={() => setShowAdHocInvoice(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 text-xs font-semibold transition cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              Bill Student
            </button>

            <button
              type="button"
              onClick={() => setShowCreateStructure(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Fee Item
            </button>
          </div>
        </div>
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

      {/* Calm Summary Stat Cards (matching Attendance style) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[var(--krakye-surface)] rounded-2xl px-5 py-4 border border-[var(--krakye-border)]/70 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--krakye-muted)]">Total Billed</p>
            <p className="text-xl font-bold text-[var(--krakye-text)] mt-0.5 truncate tabular-nums">
              {formatMoney(totals?.totalBilled ?? 0)}
            </p>
            <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">{totalInvoices} invoices</p>
          </div>
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--krakye-purple)] shrink-0" />
        </div>

        <div className="bg-[var(--krakye-surface)] rounded-2xl px-5 py-4 border border-[var(--krakye-border)]/70 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--krakye-muted)]">Collected</p>
            <p className="text-xl font-bold text-[var(--krakye-text)] mt-0.5 truncate tabular-nums">
              {formatMoney(totals?.totalPaid ?? 0)}
            </p>
            <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
              {totals?.paidCount ?? 0} paid · {collectionPct}% rate
            </p>
          </div>
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
        </div>

        <div className="bg-[var(--krakye-surface)] rounded-2xl px-5 py-4 border border-[var(--krakye-border)]/70 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--krakye-muted)]">Outstanding</p>
            <p className="text-xl font-bold text-[var(--krakye-text)] mt-0.5 truncate tabular-nums">
              {formatMoney(totals?.totalBalance ?? 0)}
            </p>
            <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
              {totals?.unpaidCount ?? 0} unpaid · {totals?.partialCount ?? 0} partial
            </p>
          </div>
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
        </div>

        <div className="bg-[var(--krakye-surface)] rounded-2xl px-5 py-4 border border-[var(--krakye-border)]/70 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[var(--krakye-muted)]">Waivers &amp; Discounts</p>
            <p className="text-xl font-bold text-[var(--krakye-text)] mt-0.5 truncate tabular-nums">
              {formatMoney(totals?.totalDiscount ?? 0)}
            </p>
            <p className="text-[11px] text-[var(--krakye-muted)] mt-0.5">
              {totals?.waivedCount ?? 0} waived
            </p>
          </div>
          <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
        </div>
      </div>

      {/* Tabs */}
        <div className="flex gap-1 p-1 bg-white rounded-2xl shadow-sm border border-gray-100 w-fit">
          {(
            [
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'structures', label: 'Fee Items', icon: Layers, count: structures.length },
              { id: 'invoices', label: 'Invoices', icon: FileText, count: invoices.length },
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
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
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

            {/* Bottom-Left (6 cols): Details-style Invoice Status Stream */}
            <div className="lg:col-span-6 bg-[var(--krakye-surface)] rounded-3xl p-6 border border-[var(--krakye-border)]/70 shadow-xs flex flex-col justify-between gap-5">
              {(() => {
                const totalInv = Math.max(1, invoices.length);
                const paidCount = totals?.paidCount ?? invoices.filter((i) => i.status === 'paid').length;
                const partialCount =
                  totals?.partialCount ?? invoices.filter((i) => i.status === 'partial').length;
                const unpaidCount =
                  totals?.unpaidCount ?? invoices.filter((i) => i.status === 'unpaid').length;
                const paidPct = Math.round((paidCount / totalInv) * 100);
                const partialPct = Math.round((partialCount / totalInv) * 100);
                const unpaidPct = Math.round((unpaidCount / totalInv) * 100);

                // Symmetric stream ribbon heights at 3 stages
                const midY = 70;
                const h1 = Math.max(10, (paidPct / 100) * 44);
                const h2 = Math.max(12, ((paidPct + partialPct) / 100) * 50);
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
                        <h3 className="text-sm font-bold text-[var(--krakye-text)]">Invoice Health</h3>
                        <div className="mt-3 flex flex-wrap items-center gap-6">
                          <div>
                            <p className="text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                              {paidPct}%
                            </p>
                            <p className="text-[11px] text-[var(--krakye-muted)]">
                              Paid ({paidCount})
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
                        {invoices.length} invoices
                      </span>
                    </div>

                    <svg viewBox="0 0 480 140" className="w-full h-36 overflow-visible">
                      <path d={outerRibbon} fill="#C4B5FD" opacity="0.55" />
                      <path d={innerRibbon} fill="#7C3AED" opacity="0.85" />

                      {[
                        { x: 100, top: `${paidPct}%`, bot: `${paidCount} paid`, active: false },
                        { x: 250, top: `${collectionPct}%`, bot: `${partialCount} partial`, active: true },
                        { x: 400, top: `${unpaidPct}%`, bot: `${unpaidCount} due`, active: false },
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
                {/* Fee Items */}
                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--krakye-muted)]">
                    By Fee Item
                  </p>
                  {feeStructureData.length === 0 ? (
                    <p className="text-xs text-[var(--krakye-muted)]">
                      No invoiced fee items yet.
                    </p>
                  ) : (
                    feeStructureData.slice(0, 4).map((f) => {
                      const total = Math.max(1, f.collected + f.balance);
                      const pct = Math.round((f.collected / total) * 100);
                      return (
                        <div key={f.name} className="space-y-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-semibold text-[var(--krakye-text)] truncate">
                              {f.name}
                            </span>
                            <span className="text-[var(--krakye-muted)] tabular-nums shrink-0">
                              {pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#F3F4F6] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#7C3AED] transition-all"
                              style={{ width: `${Math.max(4, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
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
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            {structures.length === 0 ? (
              <div className="text-center py-16">
                <Layers className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-500 font-medium">No fee items yet</p>
                <p className="text-xs text-gray-400 mt-1">
                  Create a fee item (e.g. Term 1 Tuition for Grade 1, PTA Polytank Levy for All, or a student charge)
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {structures.map((s) => (
                  <div
                    key={s._id}
                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 hover:bg-gray-50/50 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-gray-900">{s.name}</h3>
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700">
                          {SCOPE_LABELS[s.scope]}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            s.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {s.status === 'published' ? 'Published' : 'Draft'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500">
                        {yearMap.get(s.academicYearId) ?? 'Academic Year'}
                        {s.gradeLevelId ? ` · ${gradeMap.get(s.gradeLevelId) ?? 'Grade'}` : ''}
                        {s.dueDate ? ` · Due ${formatDate(s.dueDate)}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-base font-bold text-gray-900">
                        {formatMoney(s.totalAmount, s.currency)}
                      </span>

                      <button
                        onClick={() => void handleGenerateInvoices(s)}
                        disabled={busyId === s._id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition-colors"
                      >
                        {busyId === s._id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        {s.status === 'published' ? 'Sync Invoices' : 'Publish & Bill'}
                      </button>

                      {s.status === 'draft' && (
                        <button
                          onClick={() => setDeleteStructureTarget(s)}
                          title="Delete draft"
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'invoices' ? (
          <div className="space-y-4">
            {/* Search & Status Filters */}
            <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by student name, number, or invoice #..."
                  className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
                />
              </div>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as InvoiceStatus | '')}
                className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-400"
              >
                <option value="">All Statuses</option>
                <option value="unpaid">Unpaid</option>
                <option value="partial">Partial</option>
                <option value="paid">Paid</option>
                <option value="waived">Waived</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              {filteredInvoices.length === 0 ? (
                <div className="text-center py-16">
                  <FileText className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                  <p className="text-sm text-gray-500">No invoices match the current filters</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {filteredInvoices.map((inv) => {
                    const { name, number } = getStudentName(inv.studentId);
                    const canPay =
                      inv.status !== 'paid' && inv.status !== 'waived' && inv.status !== 'cancelled';
                    return (
                      <div
                        key={inv._id}
                        className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 hover:bg-gray-50/50 transition-colors"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono font-semibold text-purple-600">
                              {inv.invoiceNumber}
                            </span>
                            <span className="text-sm font-bold text-gray-900">{name}</span>
                            {number && (
                              <span className="text-xs text-gray-400">({number})</span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-semibold border capitalize ${STATUS_STYLES[inv.status]}`}
                            >
                              {inv.status}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500">
                            {inv.items.map((i) => i.label).join(', ')}
                            {inv.discount > 0
                              ? ` · Waiver: -${formatMoney(inv.discount, inv.currency)}${inv.discountReason ? ` (${inv.discountReason})` : ''}`
                              : ''}
                            {inv.dueDate ? ` · Due ${formatDate(inv.dueDate)}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <div className="text-right">
                            <p className="text-sm font-bold text-gray-900">
                              Bal: {formatMoney(inv.balance, inv.currency)}
                            </p>
                            <p className="text-xs text-gray-400">
                              Total {formatMoney(inv.totalAmount, inv.currency)} · Paid{' '}
                              {formatMoney(inv.paidAmount, inv.currency)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {canPay && (
                              <>
                                <button
                                  onClick={() => setPaymentTarget(inv)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors"
                                >
                                  <Wallet className="w-3.5 h-3.5" />
                                  Pay
                                </button>
                                <button
                                  onClick={() => setDiscountTarget(inv)}
                                  title="Apply waiver or scholarship"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-xl transition-colors"
                                >
                                  <BadgePercent className="w-3.5 h-3.5" />
                                  Waive
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => void handleOpenDetail(inv)}
                              className="px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-xl transition-colors"
                            >
                              Details
                            </button>
                            {inv.status !== 'cancelled' && inv.paidAmount === 0 && (
                              <button
                                onClick={() => setCancelInvoiceTarget(inv)}
                                title="Cancel invoice"
                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Recent Payments Tab */
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900">Recent Payments</h3>
                <p className="text-xs text-gray-500">
                  {payableInvoices.length} unpaid or partial invoice
                  {payableInvoices.length === 1 ? '' : 's'} awaiting payment
                </p>
              </div>
              <button
                type="button"
                disabled={payableInvoices.length === 0}
                onClick={() => payableInvoices[0] && setPaymentTarget(payableInvoices[0])}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                Record Payment
              </button>
            </div>
            {!summary || summary.recentPayments.length === 0 ? (
              <div className="text-center py-16">
                <Wallet className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                <p className="text-sm text-gray-500">No payments recorded yet</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {summary.recentPayments.map((p) => {
                  const { name, number } = getStudentName(p.studentId);
                  return (
                    <div
                      key={p._id}
                      className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-semibold text-emerald-600">
                            {p.receiptNumber}
                          </span>
                          <span className="text-sm font-bold text-gray-900">{name}</span>
                          {number && <span className="text-xs text-gray-400">({number})</span>}
                        </div>
                        <p className="text-xs text-gray-500">
                          {PAYMENT_METHOD_LABELS[p.method]}
                          {p.reference ? ` · Ref: ${p.reference}` : ''}
                          {' · '}
                          {formatDate(p.paidAt)}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-emerald-600">
                        +{formatMoney(p.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      {/* Create Fee Structure Modal */}
      {showCreateStructure && (
        <CreateFeeStructureModal
          years={years}
          terms={terms}
          grades={grades}
          students={students}
          onClose={() => setShowCreateStructure(false)}
          onCreated={async () => {
            setShowCreateStructure(false);
            showSuccess('Fee structure created.');
            await loadAll();
          }}
          onError={showError}
        />
      )}

      {/* Ad-hoc Student Invoice Modal */}
      {showAdHocInvoice && (
        <CreateAdHocInvoiceModal
          years={years}
          terms={terms}
          students={students}
          onClose={() => setShowAdHocInvoice(false)}
          onCreated={async () => {
            setShowAdHocInvoice(false);
            showSuccess('Student invoice created.');
            await loadAll();
          }}
          onError={showError}
        />
      )}

      {/* Record Payment Modal */}
      {paymentTarget && (
        <RecordPaymentModal
          invoice={paymentTarget}
          payableInvoices={payableInvoices}
          onSelectInvoice={setPaymentTarget}
          onClose={() => setPaymentTarget(null)}
          onSaved={async () => {
            setPaymentTarget(null);
            showSuccess('Payment recorded.');
            await loadAll();
          }}
          onError={showError}
        />
      )}

      {/* Discount / Waiver Modal */}
      {discountTarget && (
        <DiscountModal
          invoice={discountTarget}
          onClose={() => setDiscountTarget(null)}
          onSaved={async () => {
            setDiscountTarget(null);
            showSuccess('Waiver / discount applied.');
            await loadAll();
          }}
          onError={showError}
        />
      )}

      {/* Invoice Detail Modal */}
      {detailTarget && (
        <InvoiceDetailModal
          invoice={detailTarget.invoice}
          payments={detailTarget.payments}
          onClose={() => setDetailTarget(null)}
        />
      )}

      {/* Confirm Delete Draft Structure */}
      <ConfirmModal
        open={Boolean(deleteStructureTarget)}
        title="Delete Fee Structure"
        description={`Delete draft "${deleteStructureTarget?.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        busy={Boolean(busyId)}
        onCancel={() => setDeleteStructureTarget(null)}
        onConfirm={() => void handleDeleteStructure()}
      />

      {/* Confirm Cancel Invoice */}
      <ConfirmModal
        open={Boolean(cancelInvoiceTarget)}
        title="Cancel Invoice"
        description={`Cancel invoice ${cancelInvoiceTarget?.invoiceNumber}?`}
        confirmLabel="Cancel Invoice"
        busy={Boolean(busyId)}
        onCancel={() => setCancelInvoiceTarget(null)}
        onConfirm={() => void handleCancelInvoice()}
      />
    </div>
  );
}

// ─── Modals ───────────────────────────────────────────────────────────────────

function CreateFeeStructureModal({
  years,
  terms,
  grades,
  students,
  onClose,
  onCreated,
  onError,
}: {
  years: AcademicYear[];
  terms: Term[];
  grades: GradeLevel[];
  students: Student[];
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
  const [studentId, setStudentId] = useState(students[0]?._id ?? '');
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-gray-100">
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
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as FeeScope)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            >
              <option value="grade_level">Grade Level (all students in a grade)</option>
              <option value="school_wide">School-Wide (every enrolled student)</option>
              <option value="student">Single Student (individual charge)</option>
            </select>
          </div>

          {scope === 'grade_level' && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Grade Level</label>
              <select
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
              </select>
            </div>
          )}

          {scope === 'student' && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Student</label>
              <select
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {students.map((st) => (
                  <option key={st._id} value={st._id}>
                    {st.firstName} {st.lastName} ({st.studentNumber})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Academic Year</label>
              <select
                required
                value={academicYearId}
                onChange={(e) => setAcademicYearId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {years.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Term (optional)
              </label>
              <select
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
              </select>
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
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
            >
              {submitting ? 'Creating…' : 'Create Fee Item'}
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
  students,
  onClose,
  onCreated,
  onError,
}: {
  years: AcademicYear[];
  terms: Term[];
  students: Student[];
  onClose: () => void;
  onCreated: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [studentId, setStudentId] = useState(students[0]?._id ?? '');
  const [academicYearId, setAcademicYearId] = useState(years[0]?._id ?? '');
  const [termId, setTermId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [items, setItems] = useState<FeeItem[]>([{ label: 'Damaged Property / Charge', amount: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [discountReason, setDiscountReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Student</label>
            <select
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            >
              {students.map((st) => (
                <option key={st._id} value={st._id}>
                  {st.firstName} {st.lastName} ({st.studentNumber})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Academic Year</label>
              <select
                required
                value={academicYearId}
                onChange={(e) => setAcademicYearId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {years.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Term</label>
              <select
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
              </select>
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
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
            >
              {submitting ? 'Issuing…' : 'Issue Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function RecordPaymentModal({
  invoice,
  payableInvoices,
  onSelectInvoice,
  onClose,
  onSaved,
  onError,
}: {
  invoice: Invoice;
  payableInvoices: Invoice[];
  onSelectInvoice: (inv: Invoice) => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [amount, setAmount] = useState(invoice.balance);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.resolve().then(() => {
      setAmount(invoice.balance);
    });
  }, [invoice._id, invoice.balance]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSubmitting(true);
    try {
      await recordPayment(token, invoice._id, {
        amount: Number(amount),
        method,
        reference: reference.trim() || undefined,
        paidAt: paidAt || undefined,
        notes: notes.trim() || undefined,
      });
      await onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Record Payment</h2>
            <p className="text-xs text-gray-500">
              {invoice.invoiceNumber} · Balance {formatMoney(invoice.balance, invoice.currency)}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {payableInvoices.length > 1 && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Invoice</label>
              <select
                value={invoice._id}
                onChange={(e) => {
                  const next = payableInvoices.find((i) => i._id === e.target.value);
                  if (next) onSelectInvoice(next);
                }}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold"
              >
                {payableInvoices.map((inv) => {
                  const stName =
                    typeof inv.studentId === 'object'
                      ? `${inv.studentId.firstName} ${inv.studentId.lastName}`
                      : inv.studentId;
                  return (
                    <option key={inv._id} value={inv._id}>
                      {inv.invoiceNumber} · {stName} (Bal: {formatMoney(inv.balance, inv.currency)})
                    </option>
                  );
                })}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Amount</label>
            <input
              required
              type="number"
              min={0.01}
              max={invoice.balance}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Payment Date</label>
              <DatePicker value={paidAt} onChange={setPaidAt} placeholder="Select date" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Reference (optional)
            </label>
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="MoMo ID, bank slip, or receipt #"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Notes (optional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any remarks..."
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
            >
              {submitting ? 'Saving…' : 'Save Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DiscountModal({
  invoice,
  onClose,
  onSaved,
  onError,
}: {
  invoice: Invoice;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [discount, setDiscount] = useState(invoice.discount);
  const [reason, setReason] = useState(invoice.discountReason ?? '');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    setSubmitting(true);
    try {
      await updateInvoice(token, invoice._id, {
        discount: Number(discount),
        discountReason: reason.trim() || undefined,
      });
      await onSaved();
    } catch (err) {
      onError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Apply Waiver / Scholarship</h2>
            <p className="text-xs text-gray-500">
              {invoice.invoiceNumber} · Total {formatMoney(invoice.totalAmount, invoice.currency)}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-gray-600">Discount Amount</label>
              <button
                type="button"
                onClick={() => setDiscount(invoice.totalAmount)}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Full Waiver ({formatMoney(invoice.totalAmount, invoice.currency)})
              </button>
            </div>
            <input
              required
              type="number"
              min={0}
              max={invoice.totalAmount}
              step="0.01"
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value))}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Reason</label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Academic scholarship, Staff child, Hardship waiver"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
            >
              {submitting ? 'Applying…' : 'Apply'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function InvoiceDetailModal({
  invoice,
  payments,
  onClose,
}: {
  invoice: Invoice;
  payments: Payment[];
  onClose: () => void;
}) {
  const { name, number } = getStudentName(invoice.studentId);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs font-mono font-semibold text-purple-600">
              {invoice.invoiceNumber}
            </span>
            <h2 className="text-lg font-bold text-gray-900">
              {name} {number ? `(${number})` : ''}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-gray-50 rounded-2xl p-4 space-y-2">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Line Items</p>
          {invoice.items.map((item, idx) => (
            <div key={idx} className="flex justify-between text-sm text-gray-700">
              <span>{item.label}</span>
              <span className="font-semibold">{formatMoney(item.amount, invoice.currency)}</span>
            </div>
          ))}
          {invoice.discount > 0 && (
            <div className="flex justify-between text-sm text-blue-600 pt-1 border-t border-gray-200">
              <span>
                Waiver / Discount{invoice.discountReason ? ` (${invoice.discountReason})` : ''}
              </span>
              <span className="font-semibold">
                -{formatMoney(invoice.discount, invoice.currency)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-sm font-bold text-gray-900 pt-2 border-t border-gray-200">
            <span>Remaining Balance</span>
            <span>{formatMoney(invoice.balance, invoice.currency)}</span>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
            Payments ({payments.length})
          </p>
          {payments.length === 0 ? (
            <p className="text-xs text-gray-400 py-2">No payments recorded for this invoice.</p>
          ) : (
            <div className="divide-y divide-gray-100 border border-gray-100 rounded-2xl">
              {payments.map((p) => (
                <div key={p._id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-gray-800">{p.receiptNumber}</p>
                    <p className="text-xs text-gray-400">
                      {PAYMENT_METHOD_LABELS[p.method]}
                      {p.reference ? ` · ${p.reference}` : ''} · {formatDate(p.paidAt)}
                    </p>
                  </div>
                  <span className="font-bold text-emerald-600">
                    +{formatMoney(p.amount, invoice.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
