'use client';

import { ArrowLeft, ClipboardCheck, CornerUpLeft, Search } from 'lucide-react';
import NextImage from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { SendBackModal } from '@/components/grade-signoff-modals';
import { GradeReviewThread, REVIEW_ROLE_LABEL } from '@/components/grade-review-thread';
import {
  getClassResults,
  getGradeSignoffs,
  type ClassResultsResponse,
  type GradeSignoffSubject,
  type GradeSignoffWorkflow,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { canOptimizeImage } from '@/lib/images';
import { GradeText } from '@/components/grade-text';
import { LoadingCap } from '@/components/loading-states';

function formatDate(value?: string): string {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function initials(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

/** Marks rounded for display, without trailing zeros (12.5, 30, 7.25). */
function formatMark(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** One signed-off subject of a class, as a table of every pupil's scores, with the admin's actions. */
export default function SignedOffSubjectPage() {
  const params = useParams<{ classId: string; subjectId: string }>();
  const classId = params?.classId ?? '';
  const subjectId = params?.subjectId ?? '';
  // The term comes in the link from Result Sign-offs (?termId=…); null until read in the browser.
  const [termParam, setTermParam] = useState<string | null>(null);
  const termId = termParam ?? '';
  useEffect(() => {
    void Promise.resolve().then(() =>
      setTermParam(new URLSearchParams(window.location.search).get('termId') ?? ''),
    );
  }, []);

  const [workflow, setWorkflow] = useState<GradeSignoffWorkflow | null>(null);
  const [results, setResults] = useState<ClassResultsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sendBackOpen, setSendBackOpen] = useState(false);
  const [threadKey, setThreadKey] = useState(0);

  const load = useCallback(async () => {
    if (termParam === null) return;
    const token = getAccessToken();
    if (!token || !termId || !classId || !subjectId) {
      setError(termId ? 'Sign in again to view these grades.' : 'Choose a term from Result Sign-offs first.');
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [signoffs, classResults] = await Promise.all([
        getGradeSignoffs(token, { termId, classSectionId: classId }),
        getClassResults(token, { termId, classSectionId: classId, subjectId }),
      ]);
      setWorkflow(signoffs.workflows[0] ?? null);
      setResults(classResults);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'These grades could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [termParam, termId, classId, subjectId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const subject: GradeSignoffSubject | undefined = workflow?.subjects.find((item) => item.subjectId === subjectId);
  const assessments = useMemo(() => results?.assessments ?? [], [results]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (results?.rows ?? [])
      .filter((row) =>
        !q || `${row.student.firstName} ${row.student.lastName}`.toLowerCase().includes(q),
      )
      .map((row) => ({
        row,
        result: row.results.find((item) => item.subjectId === subjectId),
      }));
  }, [results, query, subjectId]);

  const backHref = `/dashboard/assessment?tab=sign-offs&termId=${encodeURIComponent(termId)}&classId=${encodeURIComponent(classId)}`;

  // Why each action can't be used right now (empty when it can).
  const reviewBlocked = !workflow || !subject
    ? ''
    : workflow.releasedAt
      ? `Results were released ${formatDate(workflow.releasedAt)}, so it can no longer be sent back.`
      : !subject.signedOff
        ? subject.sentBack
          ? `Sent back to ${subject.teacherName}. They need to sign off again first.`
          : `${subject.teacherName} hasn't signed off this subject yet, so they can still change it.`
        : '';
  const classTeacherName = workflow?.classTeacher?.name ?? 'the class teacher';

  return (
    <div className="w-full space-y-6">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Result Sign-offs
      </Link>

      <div className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-7">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md">
              <ClipboardCheck className="h-3.5 w-3.5" />
              {subject?.returnedToClassTeacher
                ? 'With Class Teacher'
                : subject?.signedOff
                  ? 'Signed Off'
                  : subject?.sentBack
                    ? 'Sent Back'
                    : 'Not Signed Off'}
            </span>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{subject?.subjectName ?? 'Subject Grades'}</h1>
            {workflow ? (
              <p className="text-xs text-white/80 sm:text-sm">
                {[
                  workflow.className,
                  workflow.termName,
                  subject?.teacherName,
                  subject?.signedAt ? `Signed off ${formatDate(subject.signedAt)}` : null,
                  subject?.classTeacherSignedAt ? `Class review ${formatDate(subject.classTeacherSignedAt)}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}
          </div>
        </div>
        <BrandBannerIllustration />
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-3xl border border-gray-100 bg-white py-20">
          <LoadingCap className="py-0" />
        </div>
      ) : error || !workflow || !subject ? (
        <div className="rounded-3xl border border-red-200 bg-white p-8 text-center text-sm text-red-600">
          {error ?? 'This subject is not taught in this class.'}
        </div>
      ) : (
        <>
          {subject.sentBack && !subject.signedOff ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Sent back to {subject.teacherName} on {formatDate(subject.sentBack.at)}
              {subject.sentBack.by ? ` by ${subject.sentBack.by.name} (${REVIEW_ROLE_LABEL[subject.sentBack.by.role]})` : ''}
              {subject.sentBack.note ? `: “${subject.sentBack.note}”` : '.'} Waiting for them to sign off again.
            </div>
          ) : null}
          {subject.returnedToClassTeacher ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Returned to {classTeacherName} on {formatDate(subject.returnedToClassTeacher.at)}
              {subject.returnedToClassTeacher.note ? `: “${subject.returnedToClassTeacher.note}”` : '.'} Waiting
              for them to review it again.
            </div>
          ) : null}
          <div className="flex flex-col gap-3 rounded-3xl border border-gray-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="min-w-0 space-y-1 text-xs text-[var(--krakye-muted)]">
              <p className="text-sm font-bold text-gray-900">Send Back for Review</p>
              <p>
                {reviewBlocked ||
                  (subject.canSendBackToClassTeacher
                    ? `Found a mistake? Send it back to ${subject.teacherName} to correct, or to ${classTeacherName} to look at again.`
                    : `Found a mistake? Send it back to ${subject.teacherName}. They'll be able to change it and sign off again.`)}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSendBackOpen(true)}
                disabled={Boolean(reviewBlocked)}
                title={reviewBlocked || undefined}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CornerUpLeft className="h-4 w-4" />
                Send Back
              </button>
            </div>
          </div>

          <GradeReviewThread termId={termId} classSectionId={classId} subjectId={subjectId} reloadKey={threadKey} />

          <div className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <h2 className="text-sm font-bold text-gray-900">Scores</h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  {rows.length} {rows.length === 1 ? 'pupil' : 'pupils'} · {assessments.length}{' '}
                  {assessments.length === 1 ? 'assessment' : 'assessments'} · weights total {subject.weightTotal}%
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search pupils"
                  aria-label="Search pupils"
                  className="w-full rounded-full border border-gray-200 bg-gray-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-[var(--krakye-purple)]"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm" style={{ minWidth: 360 + assessments.length * 130 }}>
                <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
                  <tr>
                    <th className="w-12 px-4 py-3 font-semibold">#</th>
                    <th className="px-4 py-3 font-semibold">Pupil</th>
                    {assessments.map((assessment) => (
                      <th key={assessment._id} className="px-4 py-3 text-right font-semibold">
                        <span className="block whitespace-nowrap text-gray-700">{assessment.name}</span>
                        <span className="block whitespace-nowrap font-normal text-gray-400">
                          Out of {formatMark(assessment.weight)}
                        </span>
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right font-semibold">
                      <span className="block text-gray-700">Total</span>
                      <span className="block font-normal text-gray-400">Out of 100</span>
                    </th>
                    <th className="px-4 py-3 text-right font-semibold">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={4 + assessments.length} className="px-4 py-10 text-center text-sm text-gray-500">
                        {query ? 'No pupils match that search.' : 'No pupils in this class.'}
                      </td>
                    </tr>
                  ) : (
                    rows.map(({ row, result }, index) => (
                      <tr key={row.student._id}>
                        <td className="px-4 py-3 tabular-nums text-gray-400">{index + 1}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {row.student.photoUrl ? (
                              <NextImage
                                src={row.student.photoUrl}
                                alt=""
                                width={34}
                                height={34}
                                unoptimized={!canOptimizeImage(row.student.photoUrl)}
                                className="h-8 w-8 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-50 text-[10px] font-bold text-[var(--krakye-purple)]">
                                {initials(row.student.firstName, row.student.lastName)}
                              </span>
                            )}
                            <span className="font-semibold text-gray-800">
                              {row.student.firstName} {row.student.lastName}
                            </span>
                          </div>
                        </td>
                        {assessments.map((assessment) => {
                          // What this assessment adds to the subject total, after its weight.
                          const mark = result?.assessmentMarks?.[assessment._id];
                          return (
                            <td key={assessment._id} className="px-4 py-3 text-right tabular-nums text-gray-700">
                              {mark === null || mark === undefined ? (
                                <span className="text-gray-300">—</span>
                              ) : (
                                formatMark(mark)
                              )}
                            </td>
                          );
                        })}
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-gray-900">
                          {result?.percentage === null || result?.percentage === undefined ? (
                            <span className="text-gray-300">—</span>
                          ) : (
                            formatMark(result.percentage)
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-gray-900">
                          {result?.letterGrade ? <GradeText grade={result.letterGrade} /> : <span className="inline-block w-7 text-left text-gray-300">—</span>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <SendBackModal
        target={sendBackOpen && workflow && subject ? { workflow, subject } : null}
        onClose={() => setSendBackOpen(false)}
        onDone={async () => {
          setSendBackOpen(false);
          setThreadKey((key) => key + 1);
          await load();
        }}
      />
    </div>
  );
}
