'use client';

import { Loader2, PenLine } from 'lucide-react';
import NextImage from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { LoadingCap, TableSkeleton } from '@/components/loading-states';
import { Modal } from '@/components/modal';
import {
  ApiClientError,
  getClassResults,
  getReportNotes,
  saveReportNote,
  type ClassResultsRow,
  type ReportCardNotes,
  type ReportNotesResponse,
  type Student as StudentRecord,
} from '@/lib/api-client';

/** What this list needs of a pupil. */
type Student = Pick<StudentRecord, '_id' | 'firstName' | 'lastName' | 'photoUrl'>;
import { getAccessToken } from '@/lib/auth-storage';
import { canOptimizeImage } from '@/lib/images';
import { toast } from '@/lib/toast';
import { mark, ordinal } from './report-card-format';

const MAX_LENGTH = 300;

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiClientError || err instanceof Error ? err.message : fallback;
}

function Avatar({ student, large = false }: { student: Student; large?: boolean }) {
  const pixels = large ? 72 : 32;
  const box = large ? 'h-[72px] w-[72px] text-xl ring-2 ring-[var(--krakye-purple)] ring-offset-2' : 'h-8 w-8 text-[10px]';
  return student.photoUrl ? (
    <NextImage
      src={student.photoUrl}
      width={pixels}
      height={pixels}
      unoptimized={!canOptimizeImage(student.photoUrl)}
      alt=""
      className={`${box} shrink-0 rounded-full object-cover`}
    />
  ) : (
    <span className={`${box} flex shrink-0 items-center justify-center rounded-full bg-[var(--krakye-tint)] font-bold text-[var(--krakye-purple)]`}>
      {`${student.firstName[0] ?? ''}${student.lastName[0] ?? ''}`.toUpperCase()}
    </span>
  );
}

/** Who the remark is for and how they did this term, in view while it is written. */
function PupilResult({ student, result }: { student: Student; result: ClassResultsRow | undefined }) {
  const graded = result?.average != null;
  const stats = graded
    ? [
        ['Average', `${mark(result.average)}%`],
        ['Grade', result.letterGrade ?? '—'],
        ['Position', result.position ? ordinal(result.position) : '—'],
      ]
    : [['Average', result?.total != null ? 'Still being graded' : 'No results']];
  return (
    <div className="flex items-center gap-5 p-0.5">
      <Avatar student={student} large />
      <dl className="flex min-w-0 flex-1 rounded-2xl bg-[var(--krakye-tint)] py-3 text-center">
        {stats.map(([label, value]) => (
          <div key={label} className="min-w-0 flex-1 px-2">
            <dt className="text-[11px] text-[var(--krakye-muted)]">{label}</dt>
            <dd className={`mt-0.5 font-bold text-[var(--krakye-text)] tabular-nums ${graded ? 'text-lg' : 'text-sm'}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * The headteacher's remark on each pupil's report card for a term, written here by an
 * administrator. The class teacher's remark, conduct and interest (written in the Teacher app)
 * are shown alongside to read, not to change.
 */
export function HeadteacherRemarks({
  classId,
  termId,
  students,
  rosterSize,
  loading,
}: {
  classId: string;
  termId: string;
  /** The class's pupils, after the search. */
  students: Student[];
  rosterSize: number;
  loading: boolean;
}) {
  const key = `${classId}:${termId}`;
  const [loaded, setLoaded] = useState<{ key: string; data: ReportNotesResponse | null; results?: ClassResultsRow[]; error?: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  // Which button is saving, so only that one shows a spinner.
  const [savingWith, setSavingWith] = useState<'save' | 'next' | null>(null);
  const saving = savingWith !== null;

  useEffect(() => {
    if (!classId || !termId) return;
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    const requestKey = key;
    Promise.all([
      getReportNotes(token, { termId, classSectionId: classId }),
      // Remarks can still be written without the results.
      getClassResults(token, { termId, classSectionId: classId }).catch(() => null),
    ])
      .then(([data, results]) => {
        if (active) setLoaded({ key: requestKey, data, results: results?.rows });
      })
      .catch((err) => {
        if (active) setLoaded({ key: requestKey, data: null, error: errorMessage(err, 'Could not load the remarks.') });
      });
    return () => {
      active = false;
    };
  }, [classId, termId, key, reload]);

  const data = loaded?.key === key ? loaded.data : null;
  const loadError = loaded?.key === key ? loaded.error : undefined;
  const notesById = useMemo(
    () => new Map((data?.notes ?? []).map((note) => [note.studentId, note as ReportCardNotes])),
    [data],
  );

  if (!classId || !termId) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--krakye-border)] bg-white py-14 text-center">
        <PenLine className="mx-auto mb-2 h-8 w-8 text-[var(--krakye-purple)]/60" />
        <p className="text-sm font-semibold text-[var(--krakye-text)]">Choose a class and a term</p>
        <p className="mt-1 text-xs text-[var(--krakye-muted)]">Then write the headteacher&apos;s remark for each pupil.</p>
      </div>
    );
  }
  if (loading || (!data && !loadError)) return <TableSkeleton label="Loading the remarks..." columns={4} />;
  if (loadError) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700">
        <span>{loadError}</span>
        <button type="button" onClick={() => setReload((n) => n + 1)} className="font-semibold underline cursor-pointer">
          Try again
        </button>
      </div>
    );
  }
  if (rosterSize === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--krakye-border)] bg-white py-14 text-center">
        <p className="text-sm font-semibold text-[var(--krakye-text)]">No pupils in this class</p>
      </div>
    );
  }

  const doneCount = students.filter((s) => notesById.get(s._id)?.headteacherRemark).length;
  const editingIndex = editingId ? students.findIndex((s) => s._id === editingId) : -1;
  const editing = editingIndex >= 0 ? students[editingIndex] : null;
  const results = loaded?.key === key ? loaded.results ?? [] : [];
  const editingNote = editing ? notesById.get(editing._id) : undefined;

  function open(student: Student) {
    setEditingId(student._id);
    setDraft(notesById.get(student._id)?.headteacherRemark ?? '');
  }

  async function save(next: boolean) {
    if (!editing) return;
    const token = getAccessToken();
    if (!token) return;
    setSavingWith(next ? 'next' : 'save');
    try {
      const { note } = await saveReportNote(token, {
        termId,
        classSectionId: classId,
        studentId: editing._id,
        headteacherRemark: draft.trim() || null,
      });
      setLoaded((current) =>
        current?.key === key && current.data
          ? {
              ...current,
              data: {
                ...current.data,
                notes: [...current.data.notes.filter((n) => n.studentId !== editing._id), note],
              },
            }
          : current,
      );
      const following = next ? students[editingIndex + 1] : undefined;
      if (following) {
        setEditingId(following._id);
        setDraft(notesById.get(following._id)?.headteacherRemark ?? '');
      } else {
        toast.success(`Saved ${editing.firstName}'s remark.`);
        setEditingId(null);
      }
    } catch (err) {
      toast.error(errorMessage(err, 'The remark could not be saved.'));
    } finally {
      setSavingWith(null);
    }
  }

  const suggestions = data?.suggestions.headteacherRemark ?? [];
  const hasNext = editingIndex >= 0 && editingIndex < students.length - 1;

  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--krakye-muted)]">
        <span className="font-semibold text-[var(--krakye-text)]">
          {doneCount} of {students.length} pupils done.
        </span>{' '}
        Optional. It appears on the report card under the class teacher&apos;s remark.
      </p>

      <div className="overflow-x-auto rounded-2xl border border-gray-200/70">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-gray-50/90 text-xs font-semibold text-gray-500">
            <tr>
              <th className="w-12 px-4 py-2.5 font-semibold">#</th>
              <th className="px-4 py-2.5 font-semibold">Student</th>
              <th className="px-4 py-2.5 font-semibold">Class Teacher&apos;s Remark</th>
              <th className="px-4 py-2.5 font-semibold">Headteacher&apos;s Remark</th>
              <th className="px-4 py-2.5 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {students.map((student, index) => {
              const note = notesById.get(student._id);
              return (
                <tr key={student._id} className="bg-white transition-colors hover:bg-[var(--krakye-tint)]/35">
                  <td className="px-4 py-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-500">
                      {index + 1}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar student={student} />
                      <span className="truncate font-medium text-gray-800">
                        {student.firstName} {student.lastName}
                      </span>
                    </span>
                  </td>
                  <td className="max-w-[260px] px-4 py-3 text-xs text-gray-600">
                    <span className="line-clamp-2">{note?.classTeacherRemark || '—'}</span>
                  </td>
                  <td className="max-w-[260px] px-4 py-3 text-xs">
                    {note?.headteacherRemark ? (
                      <span className="line-clamp-2 text-gray-800">{note.headteacherRemark}</span>
                    ) : (
                      <span className="text-[var(--krakye-muted)]">Not written yet</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => open(student)}
                      className="whitespace-nowrap rounded-full bg-[var(--krakye-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:bg-[var(--krakye-purple)] hover:text-white transition cursor-pointer"
                    >
                      {note?.headteacherRemark ? 'Edit Remark' : 'Write Remark'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditingId(null)}
        busy={saving}
        icon={PenLine}
        title={editing ? `${editing.firstName} ${editing.lastName}` : ''}
        subtitle={editing ? `Headteacher's remark · Pupil ${editingIndex + 1} of ${students.length}` : undefined}
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void save(false)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--krakye-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/40 disabled:opacity-60 cursor-pointer"
            >
              {savingWith === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Save
            </button>
            {hasNext ? (
              <button
                type="button"
                onClick={() => void save(true)}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60 cursor-pointer"
              >
                {savingWith === 'next' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save &amp; Next
              </button>
            ) : null}
          </div>
        }
      >
        {editing ? (
          <div className="space-y-4">
            <PupilResult
              student={editing}
              result={results.find((row) => row.student._id === editing._id)}
            />
            <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3 text-xs">
              <p className="mb-2 font-semibold text-gray-500">From the Class Teacher</p>
              <dl className="grid grid-cols-[80px_1fr] gap-x-3 gap-y-1.5">
                <dt className="text-gray-500">Conduct</dt>
                <dd className="text-gray-800">{editingNote?.conduct || '—'}</dd>
                <dt className="text-gray-500">Interest</dt>
                <dd className="text-gray-800">{editingNote?.interest || '—'}</dd>
                <dt className="text-gray-500">Remark</dt>
                <dd className="text-gray-800">{editingNote?.classTeacherRemark || '—'}</dd>
              </dl>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-[var(--krakye-text)]">Headteacher&apos;s Remark</span>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={MAX_LENGTH}
                rows={3}
                autoFocus
                placeholder="Write a remark, or pick one below"
                className="mt-1.5 w-full resize-none rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-[var(--krakye-purple)]"
              />
            </label>

            {suggestions.length ? (
              <div className="flex flex-wrap gap-2">
                {suggestions.map((text) => {
                  const selected = draft.trim() === text;
                  return (
                    <button
                      key={text}
                      type="button"
                      onClick={() => setDraft(text)}
                      aria-pressed={selected}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        selected
                          ? 'border-[var(--krakye-purple)] bg-[var(--krakye-purple)]/10 text-[var(--krakye-purple-deep)]'
                          : 'border-[var(--krakye-border)] bg-white text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/50'
                      }`}
                    >
                      {text}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : (
          <LoadingCap />
        )}
      </Modal>
    </div>
  );
}
