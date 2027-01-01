'use client';

import { Award, Download, Eye, LayoutGrid, List, Loader2, Lock } from 'lucide-react';
import NextImage from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import { Modal } from '@/components/modal';
import {
  getClassResults,
  getReportCardHolds,
  getStudentReportCard,
  type ClassResultsRow,
  type ClassRosterItem,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';
import { ReportCardDocument } from './report-card-document';
import { mark, ordinal, toReportCardData, type ReportCardData } from './report-card-format';
import { downloadReportCardPdf } from './report-card-pdf';

type Student = ClassRosterItem['student'];
type Summary = Pick<ClassResultsRow, 'average' | 'letterGrade' | 'position'>;

function Avatar({ student, size }: { student: Student; size: 'sm' | 'md' }) {
  const box = size === 'md' ? 'w-11 h-11 text-sm' : 'w-8 h-8 text-[11px]';
  const pixels = size === 'md' ? 44 : 32;
  return student.photoUrl ? (
    <NextImage
      src={student.photoUrl}
      alt=""
      width={pixels}
      height={pixels}
      className={`${box} shrink-0 rounded-full object-cover border-2 border-[var(--krakye-purple)]/40`}
    />
  ) : (
    <span
      className={`${box} shrink-0 rounded-full bg-white border-2 border-[var(--krakye-purple)]/40 flex items-center justify-center font-bold text-[var(--krakye-purple)]`}
    >
      {student.firstName.charAt(0)}
      {student.lastName.charAt(0)}
    </span>
  );
}

/** The Report Cards tab: the class's pupils as cards or rows, each with View and Download. */
export function ReportCardRoster({
  classId,
  termId,
  academicYearName,
  students,
  rosterSize,
  loading,
}: {
  classId: string;
  termId: string;
  academicYearName: string;
  students: Student[];
  rosterSize: number;
  loading: boolean;
}) {
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [summaries, setSummaries] = useState<{ key: string; byStudent: Map<string, Summary> } | null>(null);
  const [viewing, setViewing] = useState<{ student: Student; data: ReportCardData | null } | null>(null);
  const [busyId, setBusyId] = useState('');
  const [downloading, setDownloading] = useState(false);

  const summaryKey = `${classId}:${termId}`;
  useEffect(() => {
    if (!classId || !termId) return;
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    getClassResults(token, { termId, classSectionId: classId })
      .then((res) => {
        if (!active) return;
        setSummaries({
          key: `${classId}:${termId}`,
          byStudent: new Map(res.rows.map((row) => [row.student._id, row])),
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [classId, termId]);

  // Pupils owing fees up to this term: their report card is locked for teachers and parents.
  const [holds, setHolds] = useState<{ key: string; studentIds: Set<string> } | null>(null);
  useEffect(() => {
    if (!classId || !termId) return;
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    getReportCardHolds(token, { termId, classSectionId: classId })
      .then((res) => {
        if (active) setHolds({ key: `${classId}:${termId}`, studentIds: new Set(res.studentIds) });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [classId, termId]);
  const padlock = (studentId: string) =>
    holds?.key === summaryKey && holds.studentIds.has(studentId) ? (
      <span title="Owes fees: locked for teachers and parents" className="shrink-0 text-[var(--krakye-purple)]">
        <Lock aria-label="Owes fees: locked for teachers and parents" className="h-3.5 w-3.5" />
      </span>
    ) : null;

  const summaryFor = (studentId: string) =>
    summaries?.key === summaryKey ? summaries.byStudent.get(studentId) : undefined;

  const fetchCard = useCallback(
    async (student: Student): Promise<ReportCardData | null> => {
      const token = getAccessToken();
      if (!token) throw new Error('Sign in again to open this report card.');
      const res = await getStudentReportCard(token, student._id, termId);
      return toReportCardData(res, academicYearName);
    },
    [termId, academicYearName],
  );

  async function openCard(student: Student) {
    setBusyId(`view:${student._id}`);
    try {
      setViewing({ student, data: await fetchCard(student) });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The report card could not be loaded.');
    } finally {
      setBusyId('');
    }
  }

  async function download(student: Student, preloaded?: ReportCardData | null) {
    setBusyId(`download:${student._id}`);
    setDownloading(true);
    try {
      const data = preloaded ?? (await fetchCard(student));
      if (!data) {
        toast.error(`${student.firstName} has no report card for this term yet.`);
        return;
      }
      await downloadReportCardPdf(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The report card could not be downloaded.');
    } finally {
      setBusyId('');
      setDownloading(false);
    }
  }

  const actions = (student: Student, compact = false) => (
    <div className={`flex items-center gap-1.5 ${compact ? '' : 'w-full'}`}>
      <button
        type="button"
        onClick={() => void openCard(student)}
        disabled={Boolean(busyId)}
        className={`${compact ? '' : 'flex-1'} inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 cursor-pointer disabled:cursor-wait`}
      >
        {busyId === `view:${student._id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
        View Report Card
      </button>
      <button
        type="button"
        onClick={() => void download(student)}
        disabled={Boolean(busyId)}
        aria-label={`Download ${student.firstName} ${student.lastName}'s report card`}
        title="Download PDF"
        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-purple-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-[var(--krakye-purple)] hover:border-[var(--krakye-purple)] disabled:opacity-60 cursor-pointer disabled:cursor-wait"
      >
        {busyId === `download:${student._id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
        Download
      </button>
    </div>
  );

  const resultLine = (studentId: string) => {
    const summary = summaryFor(studentId);
    if (!summary || summary.average === null) return 'No results yet';
    return [
      `Average ${mark(summary.average)}%`,
      summary.letterGrade,
      summary.position ? `${ordinal(summary.position)} in class` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  };

  if (!classId || !termId) {
    return (
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 text-center py-14">
        <Award className="w-10 h-10 mx-auto text-gray-300 mb-3" />
        <p className="text-sm text-gray-600 font-medium">Select a class and term</p>
        <p className="text-xs text-gray-400 mt-1">Every pupil&apos;s report card will be listed here.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-gray-900">
          Students <span className="font-medium text-gray-400">({rosterSize})</span>
        </p>
        <div className="inline-flex p-1 rounded-full bg-gray-100/90">
          {(['grid', 'list'] as const).map((mode) => {
            const Icon = mode === 'grid' ? LayoutGrid : List;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setView(mode)}
                aria-pressed={view === mode}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  view === mode ? 'bg-white text-[var(--krakye-purple)] shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {mode === 'grid' ? 'Grid' : 'List'}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-purple-500" />
        </div>
      ) : students.length === 0 ? (
        <p className="text-center text-sm text-gray-500 py-12">
          {rosterSize === 0 ? 'No students enrolled in this class.' : 'No students match your search.'}
        </p>
      ) : view === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {students.map((student) => (
            <div
              key={student._id}
              className="rounded-2xl bg-[#F7F5FC] border border-purple-100/80 hover:border-[var(--krakye-purple)]/50 hover:shadow-md transition-all p-3.5 flex flex-col gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar student={student} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-gray-900 truncate">
                    {student.firstName} {student.lastName}
                  </p>
                  <p className="text-[11px] text-gray-500 truncate">{student.studentNumber}</p>
                </div>
                {padlock(student._id)}
              </div>
              <p className="text-[11px] text-gray-600">{resultLine(student._id)}</p>
              {actions(student)}
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-xs">
            <thead>
              <tr className="border-b border-gray-100 text-left text-[11px] text-gray-500">
                <th className="py-2.5 pr-3 font-semibold w-10">#</th>
                <th className="py-2.5 pr-3 font-semibold">Student</th>
                <th className="py-2.5 pr-3 font-semibold">Student ID</th>
                <th className="py-2.5 pr-3 font-semibold">Average</th>
                <th className="py-2.5 pr-3 font-semibold">Grade</th>
                <th className="py-2.5 pr-3 font-semibold">Position</th>
                <th className="py-2.5 font-semibold text-right">Report Card</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {students.map((student, index) => {
                const summary = summaryFor(student._id);
                return (
                  <tr key={student._id} className="hover:bg-gray-50/60">
                    <td className="py-2.5 pr-3 text-gray-400 tabular-nums">{index + 1}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar student={student} size="sm" />
                        <span className="font-semibold text-gray-900">
                          {student.firstName} {student.lastName}
                        </span>
                        {padlock(student._id)}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-gray-600">{student.studentNumber}</td>
                    <td className="py-2.5 pr-3 tabular-nums text-gray-700">
                      {summary?.average != null ? `${mark(summary.average)}%` : '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-gray-900">{summary?.letterGrade ?? '—'}</td>
                    <td className="py-2.5 pr-3 text-gray-700">{summary?.position ? ordinal(summary.position) : '—'}</td>
                    <td className="py-2.5">
                      <div className="flex justify-end">{actions(student, true)}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        busy={downloading}
        size="xl"
        icon={Award}
        title={viewing ? `${viewing.student.firstName} ${viewing.student.lastName}` : 'Report Card'}
        subtitle={viewing?.data ? `${viewing.data.term.termName} Report Card · ${viewing.data.term.className}` : undefined}
        footer={
          viewing?.data ? (
            <button
              type="button"
              onClick={() => viewing && void download(viewing.student, viewing.data)}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 cursor-pointer disabled:cursor-wait"
            >
              {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              Download PDF
            </button>
          ) : null
        }
      >
        {viewing && !viewing.data ? (
          <p className="py-10 text-center text-sm text-gray-500">
            {viewing.student.firstName} has no report card for this term yet.
          </p>
        ) : viewing?.data ? (
          <div className="rounded-2xl bg-gray-100 p-3 sm:p-5">
            <ReportCardDocument data={viewing.data} />
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
