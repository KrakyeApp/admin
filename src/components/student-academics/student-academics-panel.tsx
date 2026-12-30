'use client';

import { Award, BookOpen, Loader2, Sigma, Trophy } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useMemo, useState } from 'react';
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
import type { ReportCardAssessment, TermSubjectResult } from '@/lib/api-client';
import { GradeText } from '@/components/grade-text';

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

const Dash = () => <span className="text-gray-300">—</span>;

/**
 * A pupil's results, as the teacher app shows them: pick a year and a term,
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
    if (yearTerms.length === 0) return '';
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

  const [loaded, setLoaded] = useState<{ key: string; report: ReportCardResponse | null } | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${studentId}:${yearId}:${period}:${reloadKey}`;

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !studentId || !period) return;
    let cancelled = false;
    const key = requestKey;
    void Promise.resolve().then(async () => {
      try {
        const res = await getStudentReportCard(token, studentId, { termId: period });
        if (!cancelled) setLoaded({ key, report: res });
      } catch (err) {
        if (!cancelled) {
          setLoaded({ key, report: null });
          setError({
            key,
            message: err instanceof ApiClientError || err instanceof Error ? err.message : 'Could not load results.',
          });
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [studentId, period, requestKey]);

  // Loading until the answer for the year and term on screen has arrived.
  const loading = Boolean(period) && loaded?.key !== requestKey;
  const report = loaded?.key === requestKey ? loaded.report : null;
  const errorMessage = error?.key === requestKey ? error.message : '';

  const termResults = report?.termResults ?? [];
  // The raw score and class position belong to one term, once it is fully graded and signed off.
  const termFinal = termResults.length === 1 && termResults[0].allSignedOff ? termResults[0] : null;
  const finalHint = 'Shown once every subject is fully graded and signed off';
  const periodLabel = selectedTerm
    ? `${selectedTerm.name}, ${selectedYear?.name ?? ''}`
    : selectedYear?.name ?? '';

  const periodOptions = yearTerms.map((t) => ({ id: t._id, label: t.name }));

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
          loading={loading}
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
          loading={loading}
          value={termFinal?.rawScore != null ? formatMarks(termFinal.rawScore) : '—'}
          icon={<Sigma />}
          accent="blue"
          description={termFinal?.rawScore != null ? `out of ${termFinal.rawScoreOutOf}` : finalHint}
          className="min-w-0"
        />
        <KpiCard
          label="Position in class"
          loading={loading}
          value={termFinal?.classPosition != null ? ordinal(termFinal.classPosition) : '—'}
          icon={<Trophy />}
          accent="amber"
          description={
            termFinal?.classPosition != null ? `of ${termFinal.classSize} in ${termFinal.className}` : finalHint
          }
          className="min-w-0"
        />
      </div>

      {errorMessage ? (
        <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-3">
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="font-semibold underline cursor-pointer">
            Try again
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--krakye-border)] bg-white py-16 text-xs text-[var(--krakye-muted)]">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--krakye-purple)]" />
          Loading results...
        </div>
      ) : errorMessage ? null : termResults.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center">
          <BookOpen className="w-8 h-8 mx-auto text-gray-300 mb-2" />
          <p className="text-sm font-semibold text-[var(--krakye-text)]">{period ? 'No results yet' : 'No terms yet'}</p>
          <p className="text-xs text-[var(--krakye-muted)] mt-1">
            {period ? 'No marks were recorded for this student in this term.' : 'This academic year has no terms set up.'}
          </p>
        </div>
      ) : (
        termResults.map((term) => (
          <TermTable key={`${term.termId}:${term.classSectionId}`} term={term} showTermName={termResults.length > 1} />
        ))
      )}

    </div>
  );
}

interface AssessmentColumn {
  key: string;
  label: string;
  /** The full score, when every subject's assessment has the same one. */
  maxScore: number | null;
}

/** Assessments are matched across subjects by name (a second "Quiz" in a subject is "Quiz 2"). */
function keyedAssessments(subject: TermSubjectResult): { key: string; label: string; assessment: ReportCardAssessment }[] {
  const seen = new Map<string, number>();
  return (subject.assessments ?? []).map((assessment) => {
    const base = assessment.name.trim().toLowerCase();
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { key: `${base}#${n}`, label: n > 1 ? `${assessment.name} ${n}` : assessment.name, assessment };
  });
}

/** One score column (and its weighted column) per assessment, in the order they were set. */
function assessmentColumns(subjects: TermSubjectResult[]): AssessmentColumn[] {
  const columns = new Map<string, { label: string; date: string; maxScores: Set<number> }>();
  for (const subject of subjects) {
    for (const { key, label, assessment } of keyedAssessments(subject)) {
      const column = columns.get(key) ?? { label, date: assessment.date, maxScores: new Set<number>() };
      if (assessment.date < column.date) column.date = assessment.date;
      column.maxScores.add(assessment.maxScore);
      columns.set(key, column);
    }
  }
  return [...columns.entries()]
    .sort((a, b) => a[1].date.localeCompare(b[1].date))
    .map(([key, column]) => ({
      key,
      label: column.label,
      maxScore: column.maxScores.size === 1 ? [...column.maxScores][0] : null,
    }));
}

const TH = 'px-4 py-2.5 font-semibold whitespace-nowrap';
const TD = 'px-4 py-3 whitespace-nowrap';

/**
 * A term's results, one row per subject: each assessment's score and the weighted marks it adds,
 * then the total out of 100, the grade, the rank and the subject teacher.
 */
function TermTable({ term, showTermName }: { term: TermResults; showTermName: boolean }) {
  const columns = assessmentColumns(term.subjects);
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

      <div className="rounded-2xl border border-gray-200/70 overflow-x-auto">
        <table aria-label={`${term.termName} results`} className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
            <tr>
              <th scope="col" className={`w-12 ${TH}`}>#</th>
              <th scope="col" className={TH}>Subject</th>
              {columns.map((column) => (
                <Fragment key={column.key}>
                  <th scope="col" className={`${TH} text-right`}>
                    {column.label}
                    {column.maxScore !== null ? ` (${formatMarks(column.maxScore)})` : ''}
                  </th>
                  <th scope="col" className={`${TH} text-right`}>Weighted</th>
                </Fragment>
              ))}
              <th scope="col" className={`${TH} text-right`}>Total (100)</th>
              <th scope="col" className={`${TH} text-center`}>Grade</th>
              <th scope="col" className={`${TH} text-right`}>Rank</th>
              <th scope="col" className={TH}>Teacher</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {term.subjects.length === 0 ? (
              <tr>
                <td colSpan={columns.length * 2 + 6} className="bg-white px-4 py-6 text-center text-xs text-[var(--krakye-muted)]">
                  No subjects for this term.
                </td>
              </tr>
            ) : (
              term.subjects.map((subject, index) => {
                const byKey = new Map(keyedAssessments(subject).map((item) => [item.key, item.assessment]));
                const total = subject.percentage ?? subject.score;
                return (
                  <tr key={subject.subjectId} className="bg-white hover:bg-[var(--krakye-tint)]/35 transition-colors">
                    <td className="px-4 py-3">
                      <span className="flex w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-[11px] font-bold items-center justify-center">
                        {index + 1}
                      </span>
                    </td>
                    <td className={`${TD} font-medium text-gray-800`}>{subject.name}</td>
                    {columns.map((column) => {
                      const assessment = byKey.get(column.key);
                      return (
                        <Fragment key={column.key}>
                          <td className={`${TD} text-right text-gray-700`}>
                            {!assessment || assessment.score === null ? (
                              <Dash />
                            ) : (
                              <>
                                {formatMarks(assessment.score)}
                                {column.maxScore === null ? (
                                  <span className="text-[var(--krakye-muted)]"> ({formatMarks(assessment.maxScore)})</span>
                                ) : null}
                              </>
                            )}
                          </td>
                          <td className={`${TD} text-right text-gray-700`}>
                            {!assessment || assessment.marks === null ? <Dash /> : formatMarks(assessment.marks)}
                          </td>
                        </Fragment>
                      );
                    })}
                    <td
                      className={`${TD} text-right font-bold ${subject.percentage === null ? 'text-[var(--krakye-muted)]' : 'text-gray-800'}`}
                    >
                      {total === null ? <Dash /> : formatMarks(total)}
                    </td>
                    <td className={`${TD} text-center`}>
                      {subject.letterGrade ? <GradeText grade={subject.letterGrade} /> : <Dash />}
                    </td>
                    <td className={`${TD} text-right text-gray-700`}>{subject.rank ? ordinal(subject.rank) : <Dash />}</td>
                    <td className={TD}>
                      {!subject.teacherName ? (
                        <Dash />
                      ) : subject.teacherUserId ? (
                        <Link
                          href={`/dashboard/people/teachers/${subject.teacherUserId}`}
                          className="text-sm text-gray-700 hover:text-[var(--krakye-purple)] transition"
                        >
                          {subject.teacherName}
                        </Link>
                      ) : (
                        <span className="text-sm text-gray-700">{subject.teacherName}</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
