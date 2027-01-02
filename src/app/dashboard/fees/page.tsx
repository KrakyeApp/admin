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
  ReceiptText,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/confirm-modal';
import { DatePicker } from '@/components/date-picker';
import { KpiCard } from '@/components/kpi-card';
import { useAdmin } from '@/lib/admin-context';
import {
  ApiClientError,
  createFeeStructure,
  createInvoice,
  deleteFeeStructure,
  feeGradeLevelIds,
  feeStudentIds,
  generateInvoicesForStructure,
  getFeeStructures,
  getFeeSummary,
  getGradeLevels,
  getInvoices,
  getStudents,
  updateFeeStructure,
  type AcademicYear,
  type PaymentSource,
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
import { PaymentsTab } from '@/components/fees/payments-tab';
import { ExpensesTab } from '@/components/fees/expenses-tab';
import { useClassRosterOptions } from '@/hooks/use-class-roster';
import {
  PAYMENT_METHOD_LABELS,
  StudentFeeAccount,
  StudentPaymentReceiptModal,
  downloadPaymentReceiptPdf,
  formatDate,
  formatMoney,
  formatMoneyCompact,
  formatCompactAmount,
  type ReceiptTarget,
} from '@/components/fees/student-fee-account';
import { usePeriod } from '@/lib/period-context';
import { toast } from '@/lib/toast';
import { LoadingCap } from '@/components/loading-states';

type FeesTab = 'overview' | 'structures' | 'students' | 'payments' | 'expenses';

const SCOPE_LABELS: Record<FeeScope, string> = {
  grade_level: 'Grade Levels',
  school_wide: 'School-Wide',
  student: 'Chosen Students',
};

function feeScopeDisplay(structure: FeeStructure, gradeMap: Map<string, string>): string {
  if (structure.scope === 'school_wide') return 'All Grades';
  if (structure.scope === 'grade_level') {
    const names = feeGradeLevelIds(structure).map((id) => gradeMap.get(id)).filter(Boolean) as string[];
    if (names.length === 0) return 'Grade Level';
    return names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} +${names.length - 2} More`;
  }
  const count = feeStudentIds(structure).length;
  return count === 1 ? '1 Student' : `${count} Students`;
}

// Shared with the student and parent pages: see StudentFeeAccount.

export default function FeesPage() {
  const { bootstrap } = useAdmin();
  const { years, terms, year, term, ready: periodReady, error: periodError, setPeriod } = usePeriod();
  const yearId = year?._id;
  const termId = term?._id;
  const [activeTab, setActiveTab] = useState<FeesTab>('overview');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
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
  const [grades, setGrades] = useState<GradeLevel[]>([]);

  // Filters
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [directoryStudents, setDirectoryStudents] = useState<Student[]>([]);
  const [directoryStudentsLoading, setDirectoryStudentsLoading] = useState(true);
  const [directoryStudentsError, setDirectoryStudentsError] = useState<string | null>(null);
  const [studentSearchReloadKey, setStudentSearchReloadKey] = useState(0);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const studentsPanelRef = useRef<HTMLDivElement>(null);
  const [studentAccountRefreshKey, setStudentAccountRefreshKey] = useState(0);
  const [initialPaymentSource, setInitialPaymentSource] = useState<PaymentSource>('all');
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string | null>(null);

  // Modals
  const [showCreateStructure, setShowCreateStructure] = useState(false);
  /** From a link (releasing results): the new fee's year, term and grades, already chosen. */
  const [newFeeDefaults, setNewFeeDefaults] = useState<NewFeeDefaults | null>(null);
  const [editingStructureTarget, setEditingStructureTarget] = useState<FeeStructure | null>(null);
  const [showAdHocInvoice, setShowAdHocInvoice] = useState(false);
  const [receiptTarget, setReceiptTarget] = useState<ReceiptTarget | null>(null);
  const [deleteStructureTarget, setDeleteStructureTarget] = useState<FeeStructure | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'expenses') {
      Promise.resolve().then(() => setActiveTab('expenses'));
      return;
    }
    if (params.get('tab') === 'structures') {
      const wantsNew = params.get('new') === '1';
      const defaults: NewFeeDefaults = {
        academicYearId: params.get('yearId') ?? '',
        termId: params.get('termId') ?? '',
        gradeLevelIds: params.get('grades')?.split(',').filter(Boolean) ?? [],
      };
      // So a refresh doesn't open the form again.
      if (wantsNew) window.history.replaceState(null, '', '/dashboard/fees?tab=structures');
      Promise.resolve().then(() => {
        setActiveTab('structures');
        if (!wantsNew) return;
        setNewFeeDefaults(defaults);
        setShowCreateStructure(true);
      });
      return;
    }
    if (params.get('tab') !== 'payments') return;
    const source = params.get('source');
    Promise.resolve().then(() => {
      setActiveTab('payments');
      if (source === 'online' || source === 'in_person') setInitialPaymentSource(source);
    });
  }, []);

  const showSuccess = (text: string) => toast.success(text);

  const showError = (err: unknown) => {
    const msg =
      err instanceof ApiClientError || err instanceof Error
        ? err.message
        : 'Something went wrong';
    toast.error(msg);
  };

  /** Only the latest request may fill the page: the term can change while one is loading. */
  const loadRequest = useRef(0);
  const loadAll = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !periodReady) return;
    const request = ++loadRequest.current;
    const period = { academicYearId: yearId, termId };
    setLoading(true);
    try {
      const [sumRes, strRes, invRes, grdRes] = await Promise.all([
        getFeeSummary(token, period),
        getFeeStructures(token, period),
        getInvoices(token, period),
        getGradeLevels(token),
      ]);
      if (request !== loadRequest.current) return;
      setSummary(sumRes);
      setStructures(strRes.feeStructures);
      setInvoices(invRes.invoices);
      setGrades(grdRes.gradeLevels);
      setLoadError(null);
    } catch (err) {
      if (request === loadRequest.current) setLoadError(err instanceof Error ? err.message : 'Could not load fees.');
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  }, [periodReady, yearId, termId]);

  /** After adding a fee or bill: show the year and term it was added to, so it can be seen. */
  async function showAdded(addedYearId: string, addedTermId: string) {
    const visible = addedYearId === yearId && (!addedTermId || addedTermId === termId);
    if (visible) await loadAll();
    else setPeriod(addedYearId, addedTermId || undefined);
  }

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
        schoolContact: bootstrap?.school.contact,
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
  const collectionRatio = netCollectable > 0 ? Math.min(1, (totals?.totalPaid ?? 0) / netCollectable) : 0;
  const collectionPct = Math.round(collectionRatio * 100);
  // Whole numbers, except where rounding would hide a real amount: GHS 75 of 36,180 is 0.2%,
  // not 0%, and anything still owed is never shown as 100%.
  const collectionLabel = (() => {
    const exact = collectionRatio * 100;
    if (exact > 0 && exact < 0.1) return '<0.1%';
    if ((collectionPct === 0 && exact > 0) || (collectionPct === 100 && exact < 100)) {
      return `${Math.min(99.9, Number(exact.toFixed(1)))}%`;
    }
    return `${collectionPct}%`;
  })();

  const standing = summary?.standing;
  const studentStanding = {
    totalStudents: standing?.students ?? 0,
    clearedCount: standing?.cleared ?? 0,
    partialCount: standing?.partial ?? 0,
    unpaidCount: standing?.unpaid ?? 0,
  };
  const owingCount = studentStanding.unpaidCount + studentStanding.partialCount;
  const totalOwed = summary?.totalOwed ?? 0;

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
<div className="relative z-10 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 py-px sm:px-2.5 sm:py-0.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[10px] sm:text-[11px] font-semibold">
                <CreditCard className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                Fees &amp; Billing
              </span>
              <span className="inline-flex items-center px-2 py-px sm:px-2.5 sm:py-0.5 rounded-full bg-white/95 text-[var(--krakye-purple)] text-[10px] sm:text-[11px] font-bold">
                {collectionLabel} Collected
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Fees &amp; Billing</h1>
            <p className="text-xs sm:text-sm text-white/80 max-w-xl">
              Manage student balances, fee items, bills, and payments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              title="Select a student to record a payment"
              className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 disabled:opacity-50 text-xs font-semibold transition cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              Record Payment
            </button>

            <button
              type="button"
              onClick={() => setShowAdHocInvoice(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/20 text-xs font-semibold transition cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              Bill Student
            </button>

            <button
              type="button"
              onClick={() => setShowCreateStructure(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              New Fee Item
            </button>
          </div>
        </div>

  <BrandBannerIllustration />
</div>

      {/* Banner */}
      {(loadError ?? periodError) && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <span>{loadError ?? periodError}</span>
          <button onClick={() => setLoadError(null)} className="opacity-70 hover:opacity-100" aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          label="Total billed"
          value={<span title={formatMoney(totals?.totalBilled ?? 0)}>{formatMoneyCompact(totals?.totalBilled ?? 0)}</span>}
          icon={<FileText />}
          description={`${studentStanding.totalStudents} billed student${studentStanding.totalStudents === 1 ? '' : 's'}`}
          valueClassName="text-lg sm:text-xl"
          className="min-w-0"
        />
        <KpiCard
          label="Collected"
          value={<span title={formatMoney(totals?.totalPaid ?? 0)}>{formatMoneyCompact(totals?.totalPaid ?? 0)}</span>}
          icon={<Wallet />}
          accent="green"
          description={`${collectionLabel} collection rate`}
          valueClassName="text-lg sm:text-xl"
          className="min-w-0"
        />
        <KpiCard
          label="Outstanding"
          value={<span title={formatMoney(totals?.totalBalance ?? 0)}>{formatMoneyCompact(totals?.totalBalance ?? 0)}</span>}
          icon={<CreditCard />}
          accent="amber"
          description={
            <span title={`Owed in every year and term: ${formatMoney(totalOwed)}`}>
              {owingCount} student{owingCount === 1 ? '' : 's'} owing · {formatMoneyCompact(totalOwed)} in all terms
            </span>
          }
          valueClassName="text-lg sm:text-xl"
          className="min-w-0"
        />
        <KpiCard
          label="Waivers & discounts"
          value={<span title={formatMoney(totals?.totalDiscount ?? 0)}>{formatMoneyCompact(totals?.totalDiscount ?? 0)}</span>}
          icon={<Receipt />}
          accent="blue"
          description={`${totals?.waivedCount ?? 0} waived`}
          valueClassName="text-lg sm:text-xl"
          className="min-w-0"
        />
      </div>

      {/* Tabs */}
        <div className="flex max-w-full gap-1 overflow-x-auto p-1 bg-white rounded-2xl shadow-sm border border-gray-100 sm:w-fit [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'structures', label: 'Fee Items', icon: Layers, count: structures.length },
              { id: 'students', label: 'Students', icon: Users },
              { id: 'payments', label: 'Payments', icon: Wallet },
              { id: 'expenses', label: 'Expenses', icon: ReceiptText },
            ] as Array<{ id: FeesTab; label: string; icon: typeof Layers; count?: number }>
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-1.5 sm:flex-none sm:gap-2 sm:px-4 sm:py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <Icon className="hidden w-4 h-4 sm:block" />
                {t.label}
                {t.count !== undefined && (
                  <span
                    className={`text-[10px] sm:text-xs px-1.5 py-0.5 rounded-full ${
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
            <LoadingCap className="py-0" />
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
                  {collectionLabel} collected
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
                          <span className="text-[11px] font-semibold text-[var(--krakye-muted)]">GHS</span>
                          <span
                            className="max-w-[8.5rem] truncate text-lg sm:text-xl font-bold text-[var(--krakye-text)] tabular-nums leading-tight"
                            title={formatMoney(totals?.totalBilled ?? totalSum)}
                          >
                            {formatCompactAmount(totals?.totalBilled ?? totalSum)}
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
                            <span className="font-bold text-[var(--krakye-text)] tabular-nums shrink-0" title={formatMoney(seg.value)}>
                              {formatMoneyCompact(seg.value)}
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
                          <title>{formatMoney(focusPt.amount)}</title>
                          {formatMoneyCompact(focusPt.amount)}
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
                            <p className="text-lg sm:text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                              {clearedPct}%
                            </p>
                            <p className="text-[11px] text-[var(--krakye-muted)]">
                              Cleared ({clearedCount})
                            </p>
                          </div>
                          <div>
                            <p className="text-lg sm:text-xl font-bold text-[var(--krakye-text)] tabular-nums">
                              {partialPct}%
                            </p>
                            <p className="text-[11px] text-[var(--krakye-muted)]">
                              Partial ({partialCount})
                            </p>
                          </div>
                          <div>
                            <p className="text-lg sm:text-xl font-bold text-[var(--krakye-text)] tabular-nums">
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
                        { x: 250, top: collectionLabel, bot: `${partialCount} partial`, active: true },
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
              <p className="text-sm text-gray-500 font-medium">{term ? `No fee items for ${term.name}` : 'No fee items'}</p>
              <p className="text-xs text-gray-400 mt-1">
                Create a fee item (e.g. Term 1 Tuition for Grade 1, PTA Polytank Levy for All, or a student charge)
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-gray-200/70 bg-white">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-gray-50/90">
                  <tr>
                    <th className="w-12 px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">#</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Fee Item</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Grade / Scope</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Year / Term</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Due Date</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Status</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap">Amount</th>
                    <th className="px-4 py-2.5 text-xs font-semibold text-gray-500 whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {structures.map((s, index) => {
                    const scopeDisplay = feeScopeDisplay(s, gradeMap);
                    const yearLabel = yearMap.get(s.academicYearId) ?? '—';
                    const termLabel = s.termId ? terms.find((t) => t._id === s.termId)?.name : undefined;
                    return (
                      <tr key={s._id} className="transition-colors hover:bg-[var(--krakye-tint)]/35">
                        <td className="px-4 py-3 text-xs font-medium text-gray-400">{index + 1}</td>
                        <td className="max-w-[16rem] px-4 py-3">
                          <p className="truncate text-sm font-semibold text-gray-900" title={s.name}>{s.name}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex whitespace-nowrap rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--krakye-purple)]">
                            {scopeDisplay}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <p className="text-xs font-medium text-gray-800">{yearLabel}</p>
                          <p className="text-[11px] text-[var(--krakye-muted)]">{termLabel ?? 'Full Year'}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                          {s.dueDate ? formatDate(s.dueDate) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              s.status === 'published' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {s.status === 'published' ? 'Published' : 'Draft'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-sm font-bold tabular-nums text-gray-900">
                          {formatMoney(s.totalAmount, s.currency)}
                        </td>
                        <td className="px-4 py-3">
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
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleGenerateInvoices(s)}
                              disabled={busyId === s._id}
                              aria-label={s.status === 'published' ? `Bill students for ${s.name}` : `Publish and bill ${s.name}`}
                              className="group/btn relative p-2 text-purple-600 hover:bg-purple-50 hover:text-purple-700 disabled:opacity-50 rounded-full transition-colors cursor-pointer"
                            >
                              {busyId === s._id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                              <span
                              className={`pointer-events-none absolute right-0 whitespace-nowrap rounded-lg bg-[var(--krakye-purple)] px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-75 group-hover/btn:opacity-100 z-20 ${
                                index === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                              }`}
                            >
                              {s.status === 'published' ? 'Bill Students' : 'Publish & Bill'}
                            </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'students' ? (
          <div ref={studentsPanelRef} className="grid scroll-mt-20 gap-4 xl:grid-cols-[20rem_minmax(0,1fr)]">
            {selectedStudent ? (
              <section className="flex items-center gap-3 self-start rounded-3xl border border-gray-100 bg-white p-4 shadow-sm">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-50 text-xs font-bold text-purple-700">
                  {selectedStudent.firstName[0]}
                  {selectedStudent.lastName[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-900">
                    {selectedStudent.firstName} {selectedStudent.lastName}
                  </p>
                  <p className="truncate text-xs text-gray-500">{selectedStudent.studentNumber}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudentId('')}
                  className="shrink-0 cursor-pointer rounded-full border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:border-purple-300 hover:text-purple-700"
                >
                  Change Student
                </button>
              </section>
            ) : (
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
                        // The results list collapses: bring the account into view.
                        requestAnimationFrame(() =>
                          studentsPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                        );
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
            )}

            <section className="min-w-0 rounded-3xl border border-gray-100 bg-white p-4 sm:p-5 shadow-sm">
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
        ) : activeTab === 'expenses' ? (
          <ExpensesTab />
        ) : (
          <PaymentsTab
            key={initialPaymentSource}
            initialSource={initialPaymentSource}
            onSelectStudent={() => setActiveTab('students')}
            onViewReceipt={setReceiptTarget}
          />
        )}

      {/* Create Fee Structure Modal */}
      {/* Opened from a link, it waits for the years, terms and grades it starts on. */}
      {showCreateStructure && periodReady && (
        <CreateFeeStructureModal
          defaults={newFeeDefaults ?? { academicYearId: yearId ?? '', termId: termId ?? '', gradeLevelIds: [] }}
          years={years}
          terms={terms}
          grades={grades}
          onClose={() => {
            setShowCreateStructure(false);
            setNewFeeDefaults(null);
          }}
          onCreated={async (addedYearId, addedTermId) => {
            setShowCreateStructure(false);
            showSuccess(newFeeDefaults ? 'Fee item created. Press Publish & Bill on it to bill the pupils.' : 'Fee structure created.');
            setNewFeeDefaults(null);
            await showAdded(addedYearId, addedTermId);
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
      {showAdHocInvoice && periodReady && (
        <CreateAdHocInvoiceModal
          defaultYearId={yearId ?? ''}
          defaultTermId={termId ?? ''}
          years={years}
          terms={terms}
          onClose={() => setShowAdHocInvoice(false)}
          onCreated={async (addedYearId, addedTermId) => {
            setShowAdHocInvoice(false);
            showSuccess('Student invoice created.');
            await showAdded(addedYearId, addedTermId);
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

interface NewFeeDefaults {
  academicYearId: string;
  termId: string;
  gradeLevelIds: string[];
}

function CreateFeeStructureModal({
  defaults,
  years,
  terms,
  grades,
  onClose,
  onCreated,
  onError,
}: {
  /** The year, term and grades the form starts on. */
  defaults: NewFeeDefaults;
  years: AcademicYear[];
  terms: Term[];
  grades: GradeLevel[];
  onClose: () => void;
  onCreated: (academicYearId: string, termId: string) => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [academicYearId, setAcademicYearId] = useState(defaults.academicYearId);
  const [termId, setTermId] = useState(defaults.termId);
  const [scope, setScope] = useState<FeeScope>('grade_level');
  const [gradeLevelIds, setGradeLevelIds] = useState<string[]>(defaults.gradeLevelIds);
  // Chosen students, kept while the admin switches classes to pick from another one.
  const [chosenStudents, setChosenStudents] = useState<Map<string, { name: string; className: string }>>(new Map());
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
    if (scope === 'grade_level' && gradeLevelIds.length === 0) {
      onError(new Error('Choose at least one grade level.'));
      return;
    }
    if (scope === 'student' && chosenStudents.size === 0) {
      onError(new Error('Choose at least one student.'));
      return;
    }
    setSubmitting(true);
    try {
      await createFeeStructure(token, {
        name: name.trim(),
        amount: Number(amount) || 0,
        academicYearId,
        termId: termId || undefined,
        scope,
        gradeLevelIds: scope === 'grade_level' ? gradeLevelIds : undefined,
        studentIds: scope === 'student' ? [...chosenStudents.keys()] : undefined,
        dueDate: dueDate || undefined,
      });
      await onCreated(academicYearId, termId);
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
              <option value="grade_level">Grade Levels (all students in the grades you choose)</option>
              <option value="school_wide">School-Wide (every enrolled student)</option>
              <option value="student">Chosen Students (one or more students)</option>
            </StyledSelect>
          </div>

          {scope === 'grade_level' && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-xs font-semibold text-gray-600">Grade Levels</label>
                <button
                  type="button"
                  onClick={() =>
                    setGradeLevelIds(gradeLevelIds.length === grades.length ? [] : grades.map((g) => g._id))
                  }
                  className="text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
                >
                  {gradeLevelIds.length === grades.length ? 'Clear All' : 'Select All'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-gray-200 bg-gray-50 p-2 sm:grid-cols-3">
                {grades.map((g) => {
                  const checked = gradeLevelIds.includes(g._id);
                  return (
                    <label
                      key={g._id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${checked ? 'bg-white font-semibold text-gray-900 shadow-sm' : 'text-gray-700 hover:bg-white/70'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setGradeLevelIds(checked ? gradeLevelIds.filter((id) => id !== g._id) : [...gradeLevelIds, g._id])
                        }
                        className="h-4 w-4 accent-[var(--krakye-purple)]"
                      />
                      <span className="truncate">{g.name}</span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-1 text-xs text-gray-500">
                {gradeLevelIds.length === 0
                  ? 'Choose one or more grade levels.'
                  : `${gradeLevelIds.length} grade level${gradeLevelIds.length === 1 ? '' : 's'} chosen.`}
              </p>
            </div>
          )}

          {scope === 'student' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Class</label>
                <StyledSelect
                  value={classSectionId}
                  onChange={(e) => setClassSectionId(e.target.value)}
                  disabled={loadingClasses || studentClasses.length === 0}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm disabled:opacity-60"
                >
                  <option value="">
                    {loadingClasses ? 'Loading classes...' : studentClasses.length ? 'Choose class to pick students from...' : 'No classes available'}
                  </option>
                  {studentClasses.map((classSection) => (
                    <option key={classSection._id} value={classSection._id}>{classSection.name}</option>
                  ))}
                </StyledSelect>
              </div>
              {classSectionId ? (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Students</label>
                  <div className="max-h-52 space-y-0.5 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50 p-2">
                    {loadingClassStudents ? (
                      <p className="px-2 py-1.5 text-sm text-gray-500">Loading students...</p>
                    ) : classStudents.length === 0 ? (
                      <p className="px-2 py-1.5 text-sm text-gray-500">No enrolled students</p>
                    ) : (
                      classStudents.map((student) => {
                        const checked = chosenStudents.has(student._id);
                        const className = studentClasses.find((c) => c._id === classSectionId)?.name ?? '';
                        return (
                          <label
                            key={student._id}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${checked ? 'bg-white font-semibold text-gray-900 shadow-sm' : 'text-gray-700 hover:bg-white/70'}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const next = new Map(chosenStudents);
                                if (checked) next.delete(student._id);
                                else next.set(student._id, { name: `${student.firstName} ${student.lastName}`, className });
                                setChosenStudents(next);
                              }}
                              className="h-4 w-4 accent-[var(--krakye-purple)]"
                            />
                            <span className="truncate">
                              {student.firstName} {student.lastName}{' '}
                              <span className="font-normal text-gray-400">({student.studentNumber})</span>
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : null}
              <div>
                <p className="mb-1 text-xs font-semibold text-gray-600">
                  Chosen Students ({chosenStudents.size})
                </p>
                {chosenStudents.size === 0 ? (
                  <p className="text-xs text-gray-500">
                    Pick a class, tick the students, then switch class to add students from another class.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {[...chosenStudents.entries()].map(([id, chosen]) => (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 rounded-full bg-purple-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-[var(--krakye-purple)]"
                      >
                        {chosen.name}
                        {chosen.className ? <span className="text-purple-400">· {chosen.className}</span> : null}
                        <button
                          type="button"
                          aria-label={`Remove ${chosen.name}`}
                          onClick={() => {
                            const next = new Map(chosenStudents);
                            next.delete(id);
                            setChosenStudents(next);
                          }}
                          className="rounded-full p-0.5 hover:bg-purple-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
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
                  setTermId('');
                  setClassSectionId('');
                  setChosenStudents(new Map());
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
  defaultYearId,
  defaultTermId,
  years,
  terms,
  onClose,
  onCreated,
  onError,
}: {
  /** The year and term chosen in the top bar. */
  defaultYearId: string;
  defaultTermId: string;
  years: AcademicYear[];
  terms: Term[];
  onClose: () => void;
  onCreated: (academicYearId: string, termId: string) => Promise<void>;
  onError: (err: unknown) => void;
}) {
  const [studentId, setStudentId] = useState('');
  const [academicYearId, setAcademicYearId] = useState(defaultYearId);
  const [termId, setTermId] = useState(defaultTermId);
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
      await onCreated(academicYearId, termId);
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
                  setTermId('');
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

