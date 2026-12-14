'use client';

import {
  BookOpenCheck,
  Download,
  GraduationCap,
  Loader2,
  ReceiptText,
  Banknote,
  Users,
  Wallet,
  Briefcase,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DatePicker, getTodayYmd } from '@/components/date-picker';
import { StyledSelect } from '@/components/styled-select';
import { useAdmin } from '@/lib/admin-context';
import {
  ApiClientError,
  getAcademicYears,
  getExport,
  getTerms,
  type AcademicYear,
  type ExportDataset,
  type Term,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { downloadXlsx } from '@/lib/export-xlsx';
import { toast } from '@/lib/toast';

type Options = 'year' | 'term' | 'dates' | null;

const DATASETS: { id: ExportDataset; title: string; description: string; icon: LucideIcon; options: Options; module?: string }[] = [
  {
    id: 'pupils',
    title: 'Pupils',
    description: "Every pupil with their class, date of birth and parent's contact, plus a count of boys and girls in each class.",
    icon: GraduationCap,
    options: 'year',
  },
  { id: 'parents', title: 'Parents', description: 'Every parent with their phone, email and children.', icon: Users, options: null },
  {
    id: 'staff',
    title: 'Staff',
    description: 'Administrators, teachers and other staff, with contact and employment details.',
    icon: Briefcase,
    options: null,
  },
  {
    id: 'fee-balances',
    title: 'Fee Balances',
    description: 'What each pupil was billed, has paid and still owes for the year.',
    icon: Banknote,
    options: 'year',
    module: 'fees',
  },
  { id: 'payments', title: 'Payments', description: 'Every fee payment received, at the school or online.', icon: Wallet, options: 'dates', module: 'fees' },
  {
    id: 'expenses',
    title: 'Expenses',
    description: 'Everything the school spent, with totals by category.',
    icon: ReceiptText,
    options: 'dates',
    module: 'fees',
  },
  {
    id: 'results',
    title: 'Results',
    description: "Each class's marks and grades for a term, one sheet per class.",
    icon: BookOpenCheck,
    options: 'term',
    module: 'academics',
  },
];

/** School records as Excel files, for the school's own files or for GES returns. */
export function ExportDataSettings() {
  const { bootstrap } = useAdmin();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [yearId, setYearId] = useState('');
  const [terms, setTerms] = useState<Term[]>([]);
  const [termId, setTermId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState<ExportDataset | null>(null);

  const available = useMemo(() => {
    const enabled = new Set(bootstrap?.school.enabledModules ?? []);
    const locked = new Set(bootstrap?.school.lockedModules ?? []);
    return DATASETS.filter((dataset) => !dataset.module || (enabled.has(dataset.module) && !locked.has(dataset.module)));
  }, [bootstrap]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    getAcademicYears(token)
      .then(({ academicYears }) => {
        setYears(academicYears);
        setYearId((current) => current || (academicYears.find((y) => y.isCurrent) ?? academicYears[0])?._id || '');
      })
      .catch(() => setYears([]));
  }, []);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !yearId) return;
    let cancelled = false;
    getTerms(token, yearId)
      .then(({ terms: list }) => {
        if (cancelled) return;
        const sorted = [...list].sort((a, b) => a.sequence - b.sequence);
        setTerms(sorted);
        setTermId((sorted.find((t) => t.isCurrent) ?? sorted.at(-1))?._id ?? '');
      })
      .catch(() => {
        if (!cancelled) setTerms([]);
      });
    return () => {
      cancelled = true;
    };
  }, [yearId]);

  const download = async (dataset: ExportDataset, options: Options) => {
    const token = getAccessToken();
    if (!token) return;
    setBusy(dataset);
    try {
      const file = await getExport(token, dataset, {
        ...(options === 'year' ? { academicYearId: yearId } : {}),
        ...(options === 'term' ? { termId } : {}),
        ...(options === 'dates' ? { from, to } : {}),
      });
      await downloadXlsx(file);
      toast.success(`${file.fileName}.xlsx downloaded.`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'The export could not be made. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const selectClass = 'rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-2 text-sm min-w-[10rem]';
  const yearSelect = (
    <StyledSelect value={yearId} onChange={(event) => setYearId(event.target.value)} className={selectClass} aria-label="Academic year">
      {years.length === 0 && <option value="">No academic years</option>}
      {years.map((year) => (
        <option key={year._id} value={year._id}>{year.name}</option>
      ))}
    </StyledSelect>
  );
  const today = getTodayYmd();

  return (
    <div className="bg-[var(--krakye-surface)] rounded-2xl border border-[var(--krakye-border)] overflow-hidden">
      <div className="px-6 py-5 border-b border-[var(--krakye-border)]/70">
        <h2 className="text-base font-bold text-[var(--krakye-text)]">Export Data</h2>
        <p className="mt-1 text-sm text-[var(--krakye-muted)]">
          Download your school&apos;s records as Excel files, for your own files or for GES returns.
        </p>
      </div>
      <ul className="divide-y divide-[var(--krakye-border)]/70">
        {available.map((dataset) => {
          const Icon = dataset.icon;
          const needsTerm = dataset.options === 'term' && !termId;
          const needsYear = (dataset.options === 'year' || dataset.options === 'term') && !yearId;
          const disabled = busy !== null || needsYear || needsTerm;
          return (
            <li key={dataset.id} className="flex flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--krakye-tint)] text-[var(--krakye-purple)]">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--krakye-text)]">{dataset.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--krakye-muted)]">{dataset.description}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                {dataset.options === 'year' && yearSelect}
                {dataset.options === 'term' && (
                  <>
                    {yearSelect}
                    <StyledSelect value={termId} onChange={(event) => setTermId(event.target.value)} className={selectClass} aria-label="Term">
                      {terms.length === 0 && <option value="">No terms</option>}
                      {terms.map((term) => (
                        <option key={term._id} value={term._id}>{term.name}</option>
                      ))}
                    </StyledSelect>
                  </>
                )}
                {dataset.options === 'dates' && (
                  <>
                    <div className="w-40">
                      <DatePicker value={from} onChange={setFrom} placeholder="From: Any" maxDate={to || today} allowClear compact />
                    </div>
                    <div className="w-40">
                      <DatePicker value={to} onChange={setTo} placeholder="To: Today" maxDate={today} allowClear compact />
                    </div>
                  </>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void download(dataset.id, dataset.options)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--krakye-purple-deep)] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {busy === dataset.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  {busy === dataset.id ? 'Preparing...' : 'Download'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {(from || to) && (
        <p className="border-t border-[var(--krakye-border)]/70 px-6 py-3 text-xs text-[var(--krakye-muted)]">
          Payments and Expenses use the dates chosen. Clear them to export everything.
        </p>
      )}
    </div>
  );
}
