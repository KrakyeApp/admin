import type { ReportCardBill, ReportCardProfile, ReportCardResponse, TermResults } from '@/lib/api-client';
import { schoolContactLines } from '@/lib/school-contact';

/** Everything one printed report card needs: the API response for a single term, plus the year. */
export interface ReportCardData {
  profile: ReportCardProfile | null;
  term: TermResults;
  gradeScale: ReportCardResponse['gradeScale'];
  academicYearName: string;
}

export function toReportCardData(response: ReportCardResponse, academicYearName: string): ReportCardData | null {
  const term = response.termResults[0];
  if (!term) return null;
  return {
    profile: response.profile ?? null,
    term,
    gradeScale: response.gradeScale,
    academicYearName,
  };
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
}

/** A mark with at most one decimal place: 29.4, 63, 92.5. */
export function mark(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return String(Math.round(value * 10) / 10);
}

export function fullName(profile: ReportCardProfile | null, fallback: string): string {
  if (!profile) return fallback;
  const { firstName, middleName, lastName } = profile.student;
  return [firstName, middleName, lastName].filter(Boolean).join(' ');
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function guardianLine(profile: ReportCardProfile | null): string {
  if (!profile || profile.guardians.length === 0) return '—';
  const ordered = [...profile.guardians].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  return ordered.map((g) => g.name).join(', ');
}

export function genderLabel(gender: ReportCardProfile['student']['gender'] | undefined): string {
  return gender ? gender[0].toUpperCase() + gender.slice(1) : '—';
}

/** The school's scale as ranges, highest first: 80–100 A, 70–79 B, ... */
export function scaleRows(scale: ReportCardData['gradeScale']): { range: string; grade: string; remark: string }[] {
  const sorted = [...scale].sort((a, b) => b.min - a.min);
  return sorted.map((band, index) => {
    const top = index === 0 ? 100 : sorted[index - 1].min - 1;
    return {
      range: band.min >= top ? `${band.min}` : `${band.min}–${top}`,
      grade: band.grade,
      remark: band.remark ?? '',
    };
  });
}

/** Total of the subject percentages and the average, once every subject has a result. */
export function overall(term: TermResults): { total: number | null; outOf: number; average: number | null } {
  const done = term.subjects.filter((s) => s.percentage !== null);
  const outOf = term.subjects.length * 100;
  if (done.length === 0 || done.length !== term.subjects.length) return { total: null, outOf, average: null };
  const total = done.reduce((sum, s) => sum + (s.percentage ?? 0), 0);
  return { total, outOf, average: total / done.length };
}

export function gradeFor(average: number | null, scale: ReportCardData['gradeScale']): { grade: string; remark: string } | null {
  if (average === null) return null;
  const band = [...scale].sort((a, b) => b.min - a.min).find((b) => average >= b.min);
  return band ? { grade: band.grade, remark: band.remark ?? '' } : null;
}

/** The school's address and how to reach it, a line each, under its name on the letterhead. */
export function contactLines(profile: ReportCardProfile | null): string[] {
  return schoolContactLines(profile?.school.contact);
}

/** An amount on the bill, without the currency (the column header carries it): 1,250.00 */
export function money(amount: number): string {
  return amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export interface BillTable {
  currency: string;
  /** The bill's own items, then each earlier bill still owed, marked as an arrear. */
  items: { label: string; amount: string; arrear: string | null }[];
  /** Total, less discount and payments; the last one is what's owed. */
  summary: { label: string; amount: string; strong: boolean }[];
}

/** How an arrear is marked on the bill: "Arrears · First Term". */
function arrearTag(termName: string | null): string {
  return termName ? `Arrears · ${termName}` : 'Arrears';
}

/**
 * The bill on the report card, as one table. Once next term's bill is set it is that bill, with
 * whatever is still owed (this term's balance included) listed as arrears. Until then it is this
 * term's bill, with any older arrears.
 */
export function billTable(bill: ReportCardBill | undefined): BillTable | null {
  const base = bill?.nextTerm ?? bill?.thisTerm;
  if (!base) return null;
  const summary: BillTable['summary'] = [{ label: 'Total', amount: money(base.total + base.arrears), strong: false }];
  if (base.discount > 0) summary.push({ label: 'Discount', amount: money(base.discount), strong: false });
  if (base.paid > 0) summary.push({ label: 'Amount Paid', amount: money(base.paid), strong: false });
  summary.push({ label: 'Total Amount Payable', amount: money(base.totalToPay), strong: true });
  return {
    currency: base.currency,
    items: [
      ...base.items.map((item) => ({ label: item.label, amount: money(item.amount), arrear: null })),
      ...base.arrearsItems.map((item) => ({ label: item.label, amount: money(item.amount), arrear: arrearTag(item.termName) })),
    ],
    summary,
  };
}
