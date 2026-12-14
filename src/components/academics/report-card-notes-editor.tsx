'use client';

import { CalendarDays, MessageSquareText, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getReportNotes,
  saveReportNote,
  type ReportCardNotes,
  type ReportNotesResponse,
  type TermResults,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';

type Field = keyof ReportCardNotes;

const EMPTY: Record<Field, string> = { classTeacherRemark: '', conduct: '', interest: '', headteacherRemark: '' };

function formatDate(ymd: string): string {
  return new Date(`${ymd}T00:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function fromNotes(notes: ReportCardNotes | null | undefined): Record<Field, string> {
  return {
    classTeacherRemark: notes?.classTeacherRemark ?? '',
    conduct: notes?.conduct ?? '',
    interest: notes?.interest ?? '',
    headteacherRemark: notes?.headteacherRemark ?? '',
  };
}

/**
 * The rest of a pupil's report card for one term: attendance and the next term's start (read
 * only), and the remarks, conduct and interest, which an administrator can write or change.
 * All optional.
 */
export function ReportCardNotesEditor({
  term,
  studentId,
}: {
  term: TermResults;
  studentId: string;
}) {
  const [draft, setDraft] = useState<Record<Field, string>>(() => fromNotes(term.notes));
  const [saved, setSaved] = useState<Record<Field, string>>(() => fromNotes(term.notes));
  const [suggestions, setSuggestions] = useState<ReportNotesResponse['suggestions'] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    let active = true;
    getReportNotes(token, { termId: term.termId, classSectionId: term.classSectionId })
      .then((res) => {
        if (active) setSuggestions(res.suggestions);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [term.termId, term.classSectionId]);

  const changed = (Object.keys(EMPTY) as Field[]).some((field) => draft[field].trim() !== saved[field].trim());

  async function save() {
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    try {
      const { note } = await saveReportNote(token, {
        termId: term.termId,
        classSectionId: term.classSectionId,
        studentId,
        classTeacherRemark: draft.classTeacherRemark.trim() || null,
        conduct: draft.conduct.trim() || null,
        interest: draft.interest.trim() || null,
        headteacherRemark: draft.headteacherRemark.trim() || null,
      });
      const next = fromNotes(note);
      setSaved(next);
      setDraft(next);
      toast.success('Report card remarks saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The remarks could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const set = (field: Field) => (value: string) => setDraft((current) => ({ ...current, [field]: value }));

  return (
    <div className="space-y-4 p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-2xl bg-[var(--krakye-bg)]/70 p-3.5">
          <UserCheck className="h-5 w-5 shrink-0 text-[var(--krakye-purple)]" />
          <div>
            <p className="text-[11px] text-[var(--krakye-muted)]">Attendance</p>
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              {term.attendance
                ? `Present ${term.attendance.present} of ${term.attendance.total} days`
                : 'No attendance taken this term'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-[var(--krakye-bg)]/70 p-3.5">
          <CalendarDays className="h-5 w-5 shrink-0 text-[var(--krakye-purple)]" />
          <div>
            <p className="text-[11px] text-[var(--krakye-muted)]">Next Term Begins</p>
            <p className="text-sm font-semibold text-[var(--krakye-text)]">
              {term.nextTermBegins ? formatDate(term.nextTermBegins) : 'Not set yet'}
            </p>
          </div>
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center gap-2">
          <MessageSquareText className="h-4 w-4 text-[var(--krakye-purple)]" />
          <h3 className="text-sm font-bold text-[var(--krakye-text)]">Remarks</h3>
          <span className="text-xs text-[var(--krakye-muted)]">Optional. The class teacher can also fill these in.</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Conduct"
            value={draft.conduct}
            onChange={set('conduct')}
            options={suggestions?.conduct}
            maxLength={60}
          />
          <TextField
            label="Interest"
            value={draft.interest}
            onChange={set('interest')}
            options={suggestions?.interest}
            maxLength={100}
          />
          <TextField
            label="Class Teacher's Remark"
            value={draft.classTeacherRemark}
            onChange={set('classTeacherRemark')}
            options={suggestions?.classTeacherRemark}
            maxLength={300}
            multiline
          />
          <TextField
            label="Headteacher's Remark"
            value={draft.headteacherRemark}
            onChange={set('headteacherRemark')}
            options={suggestions?.headteacherRemark}
            maxLength={300}
            multiline
          />
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || !changed}
            className="rounded-full bg-[var(--krakye-purple)] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--krakye-purple-deep)] disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save Remarks'}
          </button>
        </div>
      </div>
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  options,
  maxLength,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options?: string[];
  maxLength: number;
  multiline?: boolean;
}) {
  const inputClass =
    'w-full rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-2 text-sm text-[var(--krakye-text)] outline-none focus:border-[var(--krakye-purple)]';
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[var(--krakye-text)]">{label}</span>
      {multiline ? (
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={maxLength}
          rows={2}
          className={inputClass}
        />
      ) : (
        <input value={value} onChange={(event) => onChange(event.target.value)} maxLength={maxLength} className={inputClass} />
      )}
      {options?.length ? (
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          {options.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onChange(value === option ? '' : option)}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                value === option
                  ? 'border-[var(--krakye-purple)] bg-[var(--krakye-purple)] text-white'
                  : 'border-[var(--krakye-border)] text-[var(--krakye-muted)] hover:bg-[var(--krakye-bg)]'
              }`}
            >
              {option}
            </button>
          ))}
        </span>
      ) : null}
    </label>
  );
}
