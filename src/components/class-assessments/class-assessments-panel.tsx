'use client';

import { ArrowLeft, BookOpen, ChevronRight, ClipboardCheck, Loader2, Pencil, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  ApiClientError,
  getAssessments,
  getClassResults,
  getExamResults,
  getGradeSignoffs,
  updateAssessment,
  type Assessment,
  type AssessmentType,
  type ClassResultsResponse,
  type ClassResultsRow,
  type GradeEntryResult,
  type GradeSignoffWorkflow,
  type SubjectAssignment,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

const TYPE_LABELS: Record<AssessmentType, string> = {
  class_test: 'Class test',
  quiz: 'Quiz',
  assignment: 'Assignment',
  midterm: 'Midterm',
  exam: 'Exam',
  final_exam: 'Final exam',
};

const WORKFLOW_STAGE: Record<GradeSignoffWorkflow['status'], string> = {
  awaiting_subject_signoffs: 'Waiting for subject teachers to sign off their subjects.',
  awaiting_class_teacher: 'Subject teachers have signed off; some class teacher reviews are still waiting.',
  awaiting_admin: 'All subject reviews complete · awaiting administrator approval',
  pending_release: 'Approved · awaiting release',
  released: 'Results released · these are the final results',
};

type ClassView = 'subjects' | 'class-results' | 'class-ranking';
type SubjectView = 'results' | 'assessments' | 'ranking';

function refId(value: string | { _id: string } | null | undefined): string {
  if (!value) return '';
  return typeof value === 'string' ? value : value._id;
}

function formatScore(score: number): string {
  return Number.isInteger(score) ? String(score) : String(Math.round(score * 100) / 100);
}

function ordinal(n: number): string {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiClientError || err instanceof Error ? err.message : fallback;
}

function StudentAvatar({ name, photoUrl, size = 28 }: { name: string; photoUrl?: string; size?: number }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return photoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photoUrl} alt="" width={size} height={size} className="rounded-full object-cover shrink-0" style={{ width: size, height: size }} />
  ) : (
    <span
      className="rounded-full bg-[var(--krakye-tint)] text-[var(--krakye-purple)] font-bold flex items-center justify-center shrink-0"
      style={{ width: size, height: size, fontSize: Math.max(9, size * 0.36) }}
    >
      {initials}
    </span>
  );
}

function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string][]; value: T; onChange: (next: T) => void }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2">
      {tabs.map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={`px-4 py-2 rounded-full text-xs font-semibold border transition cursor-pointer ${
            value === id
              ? 'bg-[var(--krakye-purple)] border-[var(--krakye-purple)] text-white'
              : 'bg-white border-[var(--krakye-border)] text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

interface Column<Row> {
  key: string;
  title: string;
  width: number;
  align?: 'right';
  grow?: boolean;
  render: (row: Row, index: number) => ReactNode;
}

/** The admin's plain table: records only, normal-case headers, scrolls sideways instead of shrinking. */
function DataTable<Row>({
  rows,
  columns,
  keyOf,
  onRowClick,
  emptyText,
}: {
  rows: Row[];
  columns: Column<Row>[];
  keyOf: (row: Row) => string;
  onRowClick?: (row: Row) => void;
  emptyText: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
        {emptyText}
      </div>
    );
  }
  const template = columns.map((c) => (c.grow ? `minmax(${c.width}px, 1fr)` : `${c.width}px`)).join(' ');
  const minWidth = columns.reduce((sum, c) => sum + c.width, 0) + columns.length * 12 + 32;
  return (
    <div className="overflow-x-auto rounded-2xl border border-[var(--krakye-border)] bg-white">
      <div style={{ minWidth }}>
        <div
          className="grid items-center gap-3 bg-gray-50/90 px-4 py-2.5 text-[11px] font-semibold text-gray-500"
          style={{ gridTemplateColumns: template }}
        >
          {columns.map((c) => (
            <span key={c.key} className={c.align === 'right' ? 'text-right' : ''}>
              {c.title}
            </span>
          ))}
        </div>
        {rows.map((row, index) => (
          <div
            key={keyOf(row)}
            role={onRowClick ? 'button' : undefined}
            tabIndex={onRowClick ? 0 : undefined}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            onKeyDown={
              onRowClick
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onRowClick(row);
                    }
                  }
                : undefined
            }
            className={`grid items-center gap-3 border-t border-gray-100 px-4 py-2.5 text-xs text-[var(--krakye-text)] transition-colors ${
              onRowClick ? 'cursor-pointer hover:bg-[var(--krakye-tint)]/35 focus:outline-none focus-visible:bg-[var(--krakye-tint)]/50' : ''
            }`}
            style={{ gridTemplateColumns: template }}
          >
            {columns.map((c) => (
              <div key={c.key} className={`min-w-0 flex items-center gap-2 ${c.align === 'right' ? 'justify-end text-right' : ''}`}>
                {c.render(row, index)}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const Muted = () => <span className="text-gray-300">—</span>;

function IndexBadge({ value }: { value: number }) {
  return (
    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500">
      {value}
    </span>
  );
}

function studentColumn<Row extends { student: ClassResultsRow['student'] }>(): Column<Row> {
  return {
    key: 'student',
    title: 'Student',
    width: 200,
    grow: true,
    render: (row) => {
      const name = `${row.student.firstName} ${row.student.lastName}`;
      return (
        <>
          <StudentAvatar name={name} photoUrl={row.student.photoUrl} size={26} />
          <span className="truncate font-semibold">{name}</span>
        </>
      );
    },
  };
}

function rankColumn(): Column<ClassResultsRow> {
  return {
    key: 'rank',
    title: 'Rank',
    width: 60,
    align: 'right',
    render: (row) =>
      row.position ? <span className="font-bold text-[var(--krakye-purple-deep)]">{ordinal(row.position)}</span> : <Muted />,
  };
}

/** The top three raised (first in the middle), everyone else listed below. */
function Leaderboard({ rows, caption, emptyText }: { rows: ClassResultsRow[]; caption: string; emptyText: string }) {
  const ranked = rows.filter((row) => row.total !== null);
  if (ranked.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
        {emptyText}
      </div>
    );
  }
  const podium = [ranked[1] ?? null, ranked[0] ?? null, ranked[2] ?? null];
  return (
    <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-5">
      <p className="text-xs text-[var(--krakye-muted)] text-center">{caption}</p>
      <div className="flex items-end justify-center gap-4 mt-6 mb-6">
        {podium.map((row, index) => {
          const first = index === 1;
          const place = first ? 1 : index === 0 ? 2 : 3;
          return (
            <div key={row?.student._id ?? `empty-${index}`} className="flex-1 max-w-[180px] flex flex-col items-center justify-end min-h-[190px]">
              {row ? (
                <>
                  <div
                    className={`relative rounded-full border-[3px] border-[var(--krakye-purple)] bg-white flex items-center justify-center mb-3 ${
                      first ? 'w-[120px] h-[120px]' : 'w-[90px] h-[90px]'
                    }`}
                  >
                    <StudentAvatar
                      name={`${row.student.firstName} ${row.student.lastName}`}
                      photoUrl={row.student.photoUrl}
                      size={first ? 106 : 78}
                    />
                    <span
                      className={`absolute -bottom-2.5 min-w-6 h-6 px-1.5 rounded-full border-2 border-white text-white text-[11px] font-bold flex items-center justify-center ${
                        first ? 'bg-amber-500' : 'bg-[var(--krakye-purple)]'
                      }`}
                    >
                      {row.position ?? place}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[var(--krakye-text)] truncate max-w-full mt-1">
                    {row.student.firstName} {row.student.lastName}
                  </p>
                  <p className="text-sm font-bold text-[var(--krakye-purple)]">{formatScore(row.total!)}</p>
                </>
              ) : null}
            </div>
          );
        })}
      </div>
      {ranked.length > 3 ? (
        <div className="divide-y divide-gray-100 border-t border-gray-100">
          {ranked.slice(3).map((row, index) => (
            <div key={row.student._id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-6 text-center text-sm font-bold text-[var(--krakye-muted)]">{row.position ?? index + 4}</span>
              <StudentAvatar name={`${row.student.firstName} ${row.student.lastName}`} photoUrl={row.student.photoUrl} size={40} />
              <span className="flex-1 truncate text-sm font-semibold text-[var(--krakye-text)]">
                {row.student.firstName} {row.student.lastName}
              </span>
              <span className="text-sm font-bold text-[var(--krakye-purple)]">{formatScore(row.total!)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Loading() {
  return (
    <div className="flex items-center justify-center py-16">
      <Loader2 className="w-6 h-6 animate-spin text-[var(--krakye-purple)]" />
    </div>
  );
}

function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-3">
      <span>{message}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="font-semibold underline cursor-pointer">
          Try again
        </button>
      ) : null}
    </div>
  );
}

interface SubjectItem {
  id: string;
  name: string;
  code?: string;
  teacherName: string | null;
}

export function ClassAssessmentsPanel({
  classSectionId,
  className,
  academicYearId,
  termId,
  termName,
  assignments,
  subjectNames,
  onAssessmentsChanged,
}: {
  classSectionId: string;
  className: string;
  academicYearId: string;
  termId: string | undefined;
  termName: string | undefined;
  assignments: SubjectAssignment[];
  /** Subject names and codes by id, for subjects the assignments don't populate. */
  subjectNames: Map<string, { name: string; code?: string }>;
  onAssessmentsChanged?: () => void;
}) {
  const [classView, setClassView] = useState<ClassView>('subjects');
  const [subjectView, setSubjectView] = useState<SubjectView>('results');
  const [subjectId, setSubjectId] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [classResults, setClassResults] = useState<ClassResultsResponse | null>(null);
  const [workflow, setWorkflow] = useState<GradeSignoffWorkflow | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [subjectResults, setSubjectResults] = useState<ClassResultsResponse | null>(null);
  const [subjectLoading, setSubjectLoading] = useState(false);
  const [subjectError, setSubjectError] = useState('');

  const [openAssessmentId, setOpenAssessmentId] = useState<string | null>(null);

  // The class's assessments, results and sign-off state for the term.
  useEffect(() => {
    const token = getAccessToken();
    if (!token || !termId) return;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      setLoading(true);
      setError('');
      try {
        const [assessRes, resultsRes, signoffRes] = await Promise.all([
          getAssessments(token, { termId, classSectionId }),
          getClassResults(token, { termId, classSectionId }),
          getGradeSignoffs(token, { termId, classSectionId }).catch(() => ({ workflows: [] })),
        ]);
        if (cancelled) return;
        setAssessments([...assessRes.assessments].sort((a, b) => b.date.localeCompare(a.date)));
        setClassResults(resultsRes);
        setWorkflow(signoffRes.workflows[0] ?? null);
      } catch (err) {
        if (!cancelled) setError(errorText(err, 'Could not load assessments for this class.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [termId, classSectionId, reloadKey]);

  // One subject's results, with what each assessment adds.
  useEffect(() => {
    const token = getAccessToken();
    if (!token || !termId || !subjectId) return;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      setSubjectLoading(true);
      setSubjectError('');
      try {
        const res = await getClassResults(token, { termId, classSectionId, subjectId });
        if (!cancelled) setSubjectResults(res);
      } catch (err) {
        if (!cancelled) setSubjectError(errorText(err, 'Could not load results for this subject.'));
      } finally {
        if (!cancelled) setSubjectLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [termId, classSectionId, subjectId, reloadKey]);

  const subjects = useMemo<SubjectItem[]>(() => {
    const list: SubjectItem[] = [];
    const seen = new Set<string>();
    for (const assignment of assignments) {
      const id = refId(assignment.subjectId);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const populated = typeof assignment.subjectId === 'object' ? assignment.subjectId : null;
      const teacher = typeof assignment.teacherUserId === 'object' ? assignment.teacherUserId : null;
      list.push({
        id,
        name: populated?.name ?? subjectNames.get(id)?.name ?? 'Subject',
        code: populated?.code ?? subjectNames.get(id)?.code,
        teacherName: teacher ? `${teacher.firstName} ${teacher.lastName}` : null,
      });
    }
    // Subjects with assessments but no assignment this year still belong in the list.
    for (const s of classResults?.subjects ?? []) {
      if (seen.has(s.subjectId)) continue;
      seen.add(s.subjectId);
      list.push({ id: s.subjectId, name: s.name, code: s.code, teacherName: null });
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [assignments, classResults, subjectNames]);

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const subjectAssessments = useMemo(
    () => assessments.filter((a) => a.subjectId === subjectId),
    [assessments, subjectId],
  );
  const openAssessment = assessments.find((a) => a._id === openAssessmentId) ?? null;

  function reload() {
    setReloadKey((key) => key + 1);
  }

  function openSubject(id: string) {
    setSubjectResults(null);
    setSubjectId(id);
    setSubjectView('results');
  }

  function handleAssessmentSaved(updated: Assessment) {
    setAssessments((current) => current.map((a) => (a._id === updated._id ? { ...a, ...updated } : a)));
    reload();
    onAssessmentsChanged?.();
  }

  const manageHref = termId
    ? `/dashboard/assessment?yearId=${academicYearId}&termId=${termId}&classId=${classSectionId}&tab=assessments`
    : null;

  const header = (
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <div>
        <h2 className="text-base font-bold text-[var(--krakye-text)]">Assessments · {termName ?? 'Select a term'}</h2>
        <p className="text-xs text-[var(--krakye-muted)]">
          Results, assessments and rankings for {className}.
        </p>
      </div>
      {manageHref ? (
        <Link
          href={manageHref}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold"
        >
          <ClipboardCheck className="w-4 h-4" />
          Manage Assessments
        </Link>
      ) : null}
    </div>
  );

  if (!termId) {
    return (
      <div className="space-y-4">
        {header}
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
          Select a term to view its assessments.
        </div>
      </div>
    );
  }

  const subjectRows = subjectResults?.rows ?? [];
  const subjectHasAssessments = (subjectResults?.subjects ?? []).some((s) => s.assessmentCount > 0);
  const subjectProvisional =
    (subjectResults?.subjects ?? []).some((s) => !s.weightsComplete) || subjectRows.some((row) => row.provisional);
  const subjectSignoff = workflow?.subjects.find((s) => s.subjectId === subjectId);

  return (
    <div className="space-y-4">
      {header}

      {error ? <ErrorNotice message={error} onRetry={reload} /> : null}

      {subjectId ? (
        <>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSubjectId('')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--krakye-border)] bg-white text-xs font-semibold text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                All subjects
              </button>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--krakye-text)] truncate">{selectedSubject?.name ?? 'Subject'}</p>
                <p className="text-[11px] text-[var(--krakye-muted)] truncate">
                  {selectedSubject?.teacherName ?? 'No teacher assigned'}
                  {subjectSignoff ? ` · ${subjectSignoff.signedOff ? 'Signed off' : 'Not signed off yet'}` : ''}
                </p>
              </div>
            </div>
            <Tabs<SubjectView>
              tabs={[
                ['results', 'Results'],
                ['assessments', `Assessments (${subjectAssessments.length})`],
                ['ranking', 'Ranking'],
              ]}
              value={subjectView}
              onChange={setSubjectView}
            />
          </div>

          {subjectView === 'assessments' ? (
            loading ? (
              <Loading />
            ) : (
              <DataTable
                rows={subjectAssessments}
                keyOf={(a) => a._id}
                onRowClick={(a) => setOpenAssessmentId(a._id)}
                emptyText={`No assessments for ${selectedSubject?.name ?? 'this subject'} in ${termName}.`}
                columns={[
                  { key: 'index', title: '#', width: 32, render: (_, i) => <IndexBadge value={i + 1} /> },
                  { key: 'name', title: 'Name', width: 200, grow: true, render: (a) => <span className="truncate font-semibold">{a.name}</span> },
                  {
                    key: 'type',
                    title: 'Type',
                    width: 110,
                    render: (a) => (
                      <span className="inline-flex rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--krakye-purple)]">
                        {TYPE_LABELS[a.type] ?? a.type}
                      </span>
                    ),
                  },
                  { key: 'date', title: 'Date', width: 110, render: (a) => <span className="text-gray-500">{formatDate(a.date)}</span> },
                  { key: 'max', title: 'Max score', width: 80, align: 'right', render: (a) => a.maxScore },
                  {
                    key: 'weight',
                    title: 'Weight',
                    width: 70,
                    align: 'right',
                    render: (a) => (a.weight === undefined ? <Muted /> : `${a.weight}%`),
                  },
                ]}
              />
            )
          ) : subjectLoading ? (
            <Loading />
          ) : subjectError ? (
            <ErrorNotice message={subjectError} onRetry={reload} />
          ) : !subjectResults ? null : !subjectHasAssessments ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
              This subject has no assessments in {termName}.
            </div>
          ) : subjectView === 'results' ? (
            <div className="space-y-2">
              {subjectProvisional ? (
                <p className="text-xs text-[var(--krakye-muted)]">
                  Provisional: the total adds up the weighted marks of the assessments graded to date.
                </p>
              ) : null}
              <DataTable
                rows={subjectRows}
                keyOf={(row) => row.student._id}
                emptyText="No students in this class."
                columns={[
                  studentColumn<ClassResultsRow>(),
                  ...(subjectResults.assessments ?? []).map<Column<ClassResultsRow>>((assessment) => ({
                    key: assessment._id,
                    title: `${assessment.name} (${formatScore(assessment.weight)})`,
                    width: 110,
                    align: 'right',
                    render: (row) => {
                      const marks = row.results[0]?.assessmentMarks?.[assessment._id] ?? null;
                      return marks === null ? <Muted /> : formatScore(marks);
                    },
                  })),
                  {
                    key: 'total',
                    title: 'Total (100)',
                    width: 90,
                    align: 'right',
                    render: (row) => (row.total === null ? <Muted /> : <span className="font-bold">{formatScore(row.total)}</span>),
                  },
                  rankColumn(),
                ]}
              />
            </div>
          ) : (
            <Leaderboard
              rows={subjectRows}
              caption={`Ranked by total in ${selectedSubject?.name ?? 'this subject'}`}
              emptyText="No grades entered yet for this subject."
            />
          )}
        </>
      ) : (
        <>
          <Tabs<ClassView>
            tabs={[
              ['subjects', `Subjects (${subjects.length})`],
              ['class-results', 'Class results'],
              ['class-ranking', 'Class ranking'],
            ]}
            value={classView}
            onChange={setClassView}
          />

          {classView !== 'subjects' && workflow ? (
            <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-4 flex items-start justify-between gap-4 flex-wrap">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--krakye-text)]">
                  Subject sign-offs: {workflow.signedSubjectCount} of {workflow.subjectCount}
                </p>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Class teacher reviews: {workflow.classTeacherSignedSubjectCount} of {workflow.subjectCount}
                </p>
                <p
                  className={`text-xs font-semibold ${
                    workflow.status === 'released'
                      ? 'text-emerald-700'
                      : workflow.status === 'awaiting_admin' || workflow.status === 'pending_release'
                        ? 'text-[var(--krakye-purple)]'
                        : 'text-[var(--krakye-muted)]'
                  }`}
                >
                  {WORKFLOW_STAGE[workflow.status]}
                </p>
                {workflow.status !== 'released' ? (
                  <p className="text-xs text-[var(--krakye-muted)]">
                    Provisional until released: each score adds up the weighted marks of the assessments graded to date.
                  </p>
                ) : null}
              </div>
              {workflow.canAdminSignOff || workflow.canRelease ? (
                <Link
                  href={`/dashboard/assessment?yearId=${academicYearId}&termId=${termId}&classId=${classSectionId}&tab=sign-offs`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--krakye-purple)] text-[var(--krakye-purple)] text-xs font-semibold hover:bg-[var(--krakye-tint)]"
                >
                  {workflow.canRelease ? 'Release results' : 'Review and approve'}
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              ) : null}
            </div>
          ) : null}

          {loading ? (
            <Loading />
          ) : classView === 'subjects' ? (
            subjects.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-10 text-center text-xs text-[var(--krakye-muted)]">
                No subjects are assigned to {className}. Assign them under the Subjects tab.
              </div>
            ) : (
              <DataTable
                rows={subjects}
                keyOf={(s) => s.id}
                onRowClick={(s) => openSubject(s.id)}
                emptyText=""
                columns={[
                  { key: 'index', title: '#', width: 32, render: (_, i) => <IndexBadge value={i + 1} /> },
                  {
                    key: 'subject',
                    title: 'Subject',
                    width: 200,
                    grow: true,
                    render: (s) => (
                      <>
                        <span className="w-7 h-7 rounded-full bg-[var(--krakye-tint)] flex items-center justify-center shrink-0">
                          <BookOpen className="w-3.5 h-3.5 text-[var(--krakye-purple)]" />
                        </span>
                        <span className="truncate font-semibold">{s.name}</span>
                      </>
                    ),
                  },
                  { key: 'code', title: 'Code', width: 80, render: (s) => (s.code ? <span className="text-gray-500">{s.code}</span> : <Muted />) },
                  {
                    key: 'teacher',
                    title: 'Teacher',
                    width: 170,
                    render: (s) => (s.teacherName ? <span className="truncate">{s.teacherName}</span> : <Muted />),
                  },
                  {
                    key: 'assessments',
                    title: 'Assessments',
                    width: 90,
                    align: 'right',
                    render: (s) => assessments.filter((a) => a.subjectId === s.id).length,
                  },
                  {
                    key: 'weights',
                    title: 'Weights',
                    width: 80,
                    align: 'right',
                    render: (s) => {
                      const info = classResults?.subjects.find((r) => r.subjectId === s.id);
                      return info && info.assessmentCount > 0 ? `${formatScore(info.weightTotal)}%` : <Muted />;
                    },
                  },
                  {
                    key: 'signoff',
                    title: 'Sign-off',
                    width: 100,
                    render: (s) => {
                      const signoff = workflow?.subjects.find((w) => w.subjectId === s.id);
                      if (!signoff) return <Muted />;
                      return signoff.signedOff ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">Signed off</span>
                      ) : (
                        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-500">Open</span>
                      );
                    },
                  },
                  { key: 'go', title: '', width: 24, align: 'right', render: () => <ChevronRight className="w-4 h-4 text-gray-400" /> },
                ]}
              />
            )
          ) : !classResults ? null : classView === 'class-ranking' ? (
            <Leaderboard rows={classResults.rows} caption="Ranked by raw score" emptyText="No grades entered yet for this term." />
          ) : (
            <DataTable
              rows={classResults.rows}
              keyOf={(row) => row.student._id}
              emptyText="No students in this class."
              columns={[
                studentColumn<ClassResultsRow>(),
                ...classResults.subjects.map<Column<ClassResultsRow>>((subject) => {
                  // The marks on offer in this subject: what its graded assessments weigh.
                  const available = Math.max(
                    0,
                    ...classResults.rows.map((row) => row.results.find((r) => r.subjectId === subject.subjectId)?.scoreOutOf ?? 0),
                  );
                  const label = subject.code || subject.name;
                  return {
                    key: subject.subjectId,
                    title: available > 0 ? `${label} (${formatScore(available)})` : label,
                    width: subject.code ? 84 : 110,
                    align: 'right',
                    render: (row) => {
                      const score = row.results.find((r) => r.subjectId === subject.subjectId)?.score ?? null;
                      return score === null ? <Muted /> : formatScore(score);
                    },
                  };
                }),
                {
                  key: 'raw',
                  title: `Raw score (${classResults.subjects.length * 100})`,
                  width: 110,
                  align: 'right',
                  render: (row) => (row.total === null ? <Muted /> : <span className="font-bold">{formatScore(row.total)}</span>),
                },
                rankColumn(),
              ]}
            />
          )}
        </>
      )}

      {openAssessment ? (
        <AssessmentModal
          key={openAssessment._id}
          assessment={openAssessment}
          subjectName={selectedSubject?.name}
          classSectionId={classSectionId}
          students={subjectRows.map((row) => row.student)}
          locked={Boolean(subjectSignoff?.signedOff || workflow?.status === 'released')}
          onClose={() => setOpenAssessmentId(null)}
          onSaved={handleAssessmentSaved}
        />
      ) : null}
    </div>
  );
}

function AssessmentModal({
  assessment,
  subjectName,
  classSectionId,
  students,
  locked,
  onClose,
  onSaved,
}: {
  assessment: Assessment;
  subjectName?: string;
  classSectionId: string;
  students: ClassResultsRow['student'][];
  locked: boolean;
  onClose: () => void;
  onSaved: (assessment: Assessment) => void;
}) {
  const [grades, setGrades] = useState<GradeEntryResult[] | null>(null);
  const [gradesError, setGradesError] = useState('');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(assessment.name);
  const [maxScore, setMaxScore] = useState(String(assessment.maxScore));
  const [weight, setWeight] = useState(assessment.weight === undefined ? '' : String(assessment.weight));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    getExamResults(token, { termId: assessment.termId, classSectionId, subjectId: assessment.subjectId })
      .then((res) => {
        if (cancelled) return;
        setGrades(res.results.filter((r) => refId(r.assessmentId) === assessment._id));
      })
      .catch((err) => {
        if (!cancelled) setGradesError(errorText(err, 'Could not load the grades for this assessment.'));
      });
    return () => {
      cancelled = true;
    };
  }, [assessment._id, assessment.termId, assessment.subjectId, classSectionId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const gradeByStudent = useMemo(
    () => new Map((grades ?? []).map((g) => [refId(g.studentId), g])),
    [grades],
  );
  const highestScore = grades && grades.length ? Math.max(...grades.map((g) => g.score)) : null;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    const trimmed = name.trim();
    const max = Number(maxScore);
    const weightValue = weight.trim() === '' ? null : Number(weight);
    if (!trimmed) return setSaveError('Enter a name.');
    if (!Number.isFinite(max) || max <= 0) return setSaveError('The maximum score must be more than 0.');
    if (highestScore !== null && max < highestScore) {
      return setSaveError(`A student already scored ${formatScore(highestScore)}. The maximum score cannot be lower than that.`);
    }
    if (weightValue !== null && (!Number.isFinite(weightValue) || weightValue < 0 || weightValue > 100)) {
      return setSaveError('The weight must be between 0 and 100.');
    }
    const payload: { name?: string; maxScore?: number; weight?: number | null } = {};
    if (trimmed !== assessment.name) payload.name = trimmed;
    if (max !== assessment.maxScore) payload.maxScore = max;
    if (weightValue !== (assessment.weight ?? null)) payload.weight = weightValue;
    if (Object.keys(payload).length === 0) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const res = await updateAssessment(token, assessment._id, payload);
      onSaved(res.assessment);
      setEditing(false);
    } catch (err) {
      setSaveError(errorText(err, 'Could not save the assessment.'));
    } finally {
      setSaving(false);
    }
  }

  const gradedCount = grades?.length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={assessment.name}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[var(--krakye-surface)] rounded-3xl shadow-xl border border-[var(--krakye-border)]"
      >
        <div className="flex items-start justify-between gap-3 p-6 pb-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[var(--krakye-text)] truncate">{assessment.name}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--krakye-muted)]">
              <span className="inline-flex rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--krakye-purple)]">
                {TYPE_LABELS[assessment.type] ?? assessment.type}
              </span>
              {subjectName ? <span>{subjectName}</span> : null}
              <span>{formatDate(assessment.date)}</span>
              <span>Maximum: {assessment.maxScore}</span>
              {assessment.weight !== undefined ? <span>Weight: {assessment.weight}%</span> : null}
              {grades ? (
                <span>
                  {gradedCount} of {students.length} graded
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!editing && !locked ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-purple)] hover:bg-[var(--krakye-tint)] cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Close"
              className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {locked ? (
          <p className="mx-6 mb-3 rounded-2xl bg-[var(--krakye-tint)] px-4 py-2.5 text-xs text-[var(--krakye-muted)]">
            This subject has been signed off, so the assessment is locked.
          </p>
        ) : null}

        {editing ? (
          <form onSubmit={handleSave} className="mx-6 mb-4 rounded-2xl border border-[var(--krakye-border)] p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_8rem_8rem] gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-[var(--krakye-muted)]">Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[var(--krakye-muted)]">Maximum score</span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={maxScore}
                  onChange={(e) => setMaxScore(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[var(--krakye-muted)]">Weight (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={weight}
                  placeholder="Not set"
                  onChange={(e) => setWeight(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--krakye-purple)]/20"
                />
              </label>
            </div>
            <p className="text-[11px] text-[var(--krakye-muted)]">
              {highestScore !== null
                ? `Grades keep their marks; percentages follow the new maximum. Highest score given: ${formatScore(highestScore)}.`
                : 'No grades have been entered yet.'}
            </p>
            {saveError ? <p className="text-xs text-red-600">{saveError}</p> : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setSaveError('');
                  setName(assessment.name);
                  setMaxScore(String(assessment.maxScore));
                  setWeight(assessment.weight === undefined ? '' : String(assessment.weight));
                }}
                disabled={saving}
                className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        ) : null}

        <div className="flex-1 overflow-y-auto px-6 pb-6">
          {gradesError ? (
            <ErrorNotice message={gradesError} />
          ) : !grades ? (
            <Loading />
          ) : (
            <DataTable
              rows={students}
              keyOf={(s) => s._id}
              emptyText="No students in this class."
              columns={[
                    {
                      key: 'student',
                      title: 'Student',
                      width: 200,
                      grow: true,
                      render: (s) => {
                        const fullName = `${s.firstName} ${s.lastName}`;
                        return (
                          <>
                            <StudentAvatar name={fullName} photoUrl={s.photoUrl} size={26} />
                            <span className="truncate font-semibold">{fullName}</span>
                          </>
                        );
                      },
                    },
                    {
                      key: 'score',
                      title: 'Score',
                      width: 70,
                      align: 'right',
                      render: (s) => {
                        const grade = gradeByStudent.get(s._id);
                        return grade ? <span className="font-bold">{formatScore(grade.score)}</span> : <Muted />;
                      },
                    },
                    {
                      key: 'percentage',
                      title: 'Percentage',
                      width: 90,
                      align: 'right',
                      render: (s) => {
                        const grade = gradeByStudent.get(s._id);
                        return grade ? `${formatScore(grade.percentage)}%` : <Muted />;
                      },
                    },
                    {
                      key: 'remarks',
                      title: 'Remarks',
                      width: 160,
                      render: (s) => {
                        const remarks = gradeByStudent.get(s._id)?.remarks;
                        return remarks ? <span className="truncate text-gray-500">{remarks}</span> : <Muted />;
                      },
                    },
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
