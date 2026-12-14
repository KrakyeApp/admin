'use client';

import { Award, BookOpen, Info, Sigma, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { KpiCard } from '@/components/kpi-card';
import { StyledSelect } from '@/components/styled-select';
import {
  ApiClientError,
  getStudentReportCard,
  type AcademicYear,
  type Enrollment,
  type ReportCardResponse,
  type Term,
  type TermResults,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

const WHOLE_YEAR = 'year';

const STATUS_COPY: Record<string, string> = {
  in_progress: 'Grades are still being entered and signed off.',
  awaiting_admin: 'Signed off by the class teacher; waiting for the school to approve.',
  pending_release: 'Approved; not yet released to parents.',
  released: 'Released to parents.',
};

function formatMarks(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '');
}

function ordinal(value: number): string {
  const mod100 = value % 100;
  const suffix =
    mod100 >= 11 && mod100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[value % 10] ?? 'th';
  return `${value}${suffix}`;
}

/** Grade colour from the percentage, so it works on any school's scale (A1, 1, A+...). */
function gradeTone(percentage: number | null | undefined): string {
  if (percentage == null) return 'bg-gray-100 text-gray-500';
  if (percentage >= 80) return 'bg-emerald-50 text-emerald-700';
  if (percentage >= 70) return 'bg-sky-50 text-sky-700';
  if (percentage >= 50) return 'bg-amber-50 text-amber-700';
  return 'bg-rose-50 text-rose-700';
}

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

const Dash = () => <span className="text-gray-300">—</span>;

/**
 * A pupil's results, as the teacher app shows them: pick a year and a term (or the whole year),
 * then one results table per term, worked out by the API. Admins see every subject.
 */
export function StudentAcademicsPanel({
  studentId,
  years,
  terms,
  enrollments,
}: {
  studentId: string;
  years: AcademicYear[];
  terms: Term[];
  enrollments: Enrollment[];
}) {
  // Years the pupil was enrolled in, newest first; every year if there's no enrollment yet.
  const yearOptions = useMemo(() => {
    const enrolledIds = new Set(enrollments.map((e) => e.academicYearId));
    const list = years.filter((y) => enrolledIds.has(y._id));
    return (list.length ? list : years).slice().sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [years, enrollments]);

  const [pickedYearId, setPickedYearId] = useState('');
  const yearId =
    pickedYearId || (yearOptions.find((y) => y.isCurrent) ?? yearOptions[0])?._id || '';
  const selectedYear = yearOptions.find((y) => y._id === yearId) ?? null;

  const yearTerms = useMemo(
    () => terms.filter((t) => t.academicYearId === yearId).sort((a, b) => a.sequence - b.sequence),
    [terms, yearId],
  );

  // Start on the current term (or the last one begun) this year; the last term of a past year.
  const defaultPeriod = useMemo(() => {
    if (yearTerms.length === 0) return WHOLE_YEAR;
    if (!selectedYear?.isCurrent) return yearTerms[yearTerms.length - 1]._id;
    const today = new Date().toISOString().slice(0, 10);
    const term =
      yearTerms.find((t) => t.isCurrent) ??
      [...yearTerms].reverse().find((t) => t.startDate.slice(0, 10) <= today) ??
      yearTerms[0];
    return term._id;
  }, [yearTerms, selectedYear]);

  const [pickedPeriod, setPickedPeriod] = useState<{ yearId: string; period: string } | null>(null);
  const period = pickedPeriod?.yearId === yearId ? pickedPeriod.period : defaultPeriod;
  const selectedTerm = yearTerms.find((t) => t._id === period) ?? null;

  const [report, setReport] = useState<ReportCardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !studentId || !yearId) return;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await getStudentReportCard(
          token,
          studentId,
          period === WHOLE_YEAR ? { academicYearId: yearId } : { termId: period },
        );
        if (!cancelled) setReport(res);
      } catch (err) {
        if (!cancelled) {
          setReport(null);
          setError(err instanceof ApiClientError || err instanceof Error ? err.message : 'Could not load results.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [studentId, yearId, period, reloadKey]);

  const termResults = report?.termResults ?? [];
  // The raw score and class position belong to one term, once it is fully graded and signed off.
  const termFinal =
    selectedTerm && termResults.length === 1 && termResults[0].allSignedOff ? termResults[0] : null;
  const finalHint = !selectedTerm ? 'Pick a term to see it' : 'Shown once every subject is fully graded and signed off';
  const periodLabel = selectedTerm
    ? `${selectedTerm.name}, ${selectedYear?.name ?? ''}`
    : `Whole year, ${selectedYear?.name ?? ''}`;

  const periodOptions = [
    ...yearTerms.map((t) => ({ id: t._id, label: t.name })),
    { id: WHOLE_YEAR, label: 'Whole year' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-base font-bold text-[var(--krakye-text)]">Results</h2>
          <p className="text-xs text-[var(--krakye-muted)]">{periodLabel}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Term" className="flex flex-wrap gap-2">
            {periodOptions.map((option) => {
              const selected = option.id === period;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setPickedPeriod({ yearId, period: option.id })}
                  className={`h-[38px] px-4 rounded-full border text-xs font-semibold transition cursor-pointer ${
                    selected
                      ? 'bg-[var(--krakye-purple)]/10 border-[var(--krakye-purple)] text-[var(--krakye-purple-deep)]'
                      : 'bg-white border-[var(--krakye-border)] text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/50'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <StyledSelect
            value={yearId}
            onChange={(e) => setPickedYearId(e.target.value)}
            aria-label="Academic year"
            className="h-[38px] rounded-full border border-[var(--krakye-border)] bg-white px-4 text-xs font-semibold"
          >
            {yearOptions.map((y) => (
              <option key={y._id} value={y._id}>
                {y.name}
                {y.isCurrent ? ' (Current)' : ''}
              </option>
            ))}
          </StyledSelect>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Average"
          value={report?.overall ? `${report.overall.average}%` : '—'}
          icon={<Award />}
          description={
            report?.overall
              ? `Grade ${report.overall.letterGrade}`
              : report && report.subjects.length > 0
                ? 'Shown once every subject is fully graded'
                : 'No results yet'
          }
          className="min-w-0"
        />
        <KpiCard
          label="Raw score"
          value={termFinal?.rawScore != null ? formatMarks(termFinal.rawScore) : '—'}
          icon={<Sigma />}
          accent="blue"
          description={termFinal?.rawScore != null ? `out of ${termFinal.rawScoreOutOf}` : finalHint}
          className="min-w-0"
        />
        <KpiCard
          label="Position in class"
          value={termFinal?.classPosition != null ? ordinal(termFinal.classPosition) : '—'}
          icon={<Trophy />}
          accent="amber"
          description={
            termFinal?.classPosition != null ? `of ${termFinal.classSize} in ${termFinal.className}` : finalHint
          }
          className="min-w-0"
        />
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="font-semibold underline cursor-pointer">
            Try again
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 rounded-2xl bg-white border border-[var(--krakye-border)] animate-pulse" />
      ) : termResults.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center">
          <BookOpen className="w-8 h-8 mx-auto text-gray-300 mb-2" />
          <p className="text-sm font-semibold text-[var(--krakye-text)]">No results yet</p>
          <p className="text-xs text-[var(--krakye-muted)] mt-1">No marks were recorded for this student in this period.</p>
        </div>
      ) : (
        termResults.map((term) => (
          <TermTable key={`${term.termId}:${term.classSectionId}`} term={term} showTermName={termResults.length > 1} />
        ))
      )}

      {report?.gradeScale?.length ? (
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--krakye-muted)]">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            SBA is the weighted marks from class tests, quizzes, assignments and mid-terms; Exam is the weighted exam
            marks; together they make the total out of 100. Grades:{' '}
            {report.gradeScale.map((band) => `${band.grade} ${band.min}+`).join(' · ')}. Grades and ranks appear once a
            subject is fully graded and signed off.{' '}
            <Link href="/dashboard/assessment?tab=report-cards" className="font-semibold text-[var(--krakye-purple)] hover:underline">
              Open report cards
            </Link>
          </span>
        </p>
      ) : null}
    </div>
  );
}

const GRID = 'grid-cols-[minmax(160px,1fr)_180px_70px_70px_70px_64px_60px]';

function TermTable({ term, showTermName }: { term: TermResults; showTermName: boolean }) {
  return (
    <div className="space-y-2">
      <div
        className={`rounded-2xl border px-4 py-2.5 text-xs ${
          term.final ? 'border-emerald-100 bg-emerald-50 text-emerald-800' : 'border-amber-100 bg-amber-50 text-amber-800'
        }`}
      >
        <span className="font-bold">
          {showTermName ? `${term.termName} · ` : ''}
          {term.className} · {term.final ? 'Final' : 'Provisional'}.
        </span>{' '}
        {STATUS_COPY[term.status]}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[var(--krakye-border)] bg-white">
        <div className="min-w-[740px]">
          <div className={`grid ${GRID} items-center gap-3 bg-gray-50/90 px-4 py-2.5 text-[11px] font-semibold text-gray-500`}>
            <span>Subject</span>
            <span>Teacher</span>
            <span className="text-right">SBA</span>
            <span className="text-right">Exam</span>
            <span className="text-right">Total</span>
            <span className="text-center">Grade</span>
            <span className="text-right">Rank</span>
          </div>
          {term.subjects.length === 0 ? (
            <p className="border-t border-gray-100 px-4 py-6 text-center text-xs text-[var(--krakye-muted)]">
              No subjects for this term.
            </p>
          ) : (
            term.subjects.map((subject) => (
              <div
                key={subject.subjectId}
                className={`grid ${GRID} items-center gap-3 border-t border-gray-100 px-4 py-2.5 text-xs text-[var(--krakye-text)]`}
              >
                <span className="truncate font-semibold">{subject.name}</span>
                <span className="flex min-w-0 items-center gap-2">
                  {subject.teacherName ? (
                    <>
                      {subject.teacherPhotoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={subject.teacherPhotoUrl} alt="" className="h-[22px] w-[22px] shrink-0 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[var(--krakye-tint)] text-[9px] font-bold text-[var(--krakye-purple)]">
                          {initials(subject.teacherName)}
                        </span>
                      )}
                      <span className="truncate text-[var(--krakye-muted)]">{subject.teacherName}</span>
                    </>
                  ) : (
                    <Dash />
                  )}
                </span>
                <span className="text-right">{subject.sba === null ? <Dash /> : formatMarks(subject.sba)}</span>
                <span className="text-right">{subject.exam === null ? <Dash /> : formatMarks(subject.exam)}</span>
                <span className={`text-right font-bold ${subject.percentage === null ? 'text-[var(--krakye-muted)]' : ''}`}>
                  {subject.percentage !== null ? (
                    formatMarks(subject.percentage)
                  ) : subject.score !== null ? (
                    formatMarks(subject.score)
                  ) : (
                    <Dash />
                  )}
                </span>
                <span className="flex justify-center">
                  {subject.letterGrade ? (
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${gradeTone(subject.percentage)}`}>
                      {subject.letterGrade}
                    </span>
                  ) : (
                    <Dash />
                  )}
                </span>
                <span className="text-right font-bold text-[var(--krakye-purple-deep)]">
                  {subject.rank ? ordinal(subject.rank) : <Dash />}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
