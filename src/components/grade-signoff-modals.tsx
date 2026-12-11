'use client';

import { ClipboardCheck, CornerUpLeft, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/modal';
import {
  approveGradeSignoff,
  sendBackGradeSignoff,
  type GradeSignoffSubject,
  type GradeSignoffWorkflow,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import { toast } from '@/lib/toast';

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

const cancelClass =
  'rounded-full border border-[var(--krakye-border)] px-4 py-2.5 text-xs font-semibold text-[var(--krakye-text)] hover:bg-gray-50 disabled:opacity-60';
const confirmClass =
  'inline-flex items-center gap-1.5 rounded-full bg-[var(--krakye-purple)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--krakye-purple-deep)] disabled:opacity-60';

/** Confirms sending a signed-off subject back to its teacher, with an optional note for them. */
export function SendBackModal({
  target,
  onClose,
  onDone,
}: {
  target: { workflow: GradeSignoffWorkflow; subject: GradeSignoffSubject } | null;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const token = getAccessToken();
    if (!token || !target) return;
    const { workflow, subject } = target;
    setBusy(true);
    try {
      await sendBackGradeSignoff(token, {
        termId: workflow.termId,
        classSectionId: workflow.classSectionId,
        subjectId: subject.subjectId,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      toast.success(`Review requested from ${subject.teacherName} for ${subject.subjectName}. They've been notified.`);
      setNote('');
      await onDone();
    } catch (error) {
      toast.error(errorText(error, "The review couldn't be requested. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={Boolean(target)}
      onClose={() => {
        setNote('');
        onClose();
      }}
      busy={busy}
      icon={CornerUpLeft}
      title="Request Review"
      subtitle={target ? `${target.subject.subjectName} · ${target.workflow.className}` : undefined}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={cancelClass}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={confirmClass}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Request Review
          </button>
        </>
      }
    >
      {target ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-[var(--krakye-muted)]">
            {target.subject.teacherName} will be able to change these grades again and will get a notification.
            They sign off again when done, then the class teacher reviews it again
            {target.workflow.adminSignedAt ? ', and the class needs your approval again' : ''}.
          </p>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-[var(--krakye-text)]">
              Comment <span className="font-normal text-[var(--krakye-muted)]">(Optional)</span>
            </span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder="e.g. Kofi's class test score looks wrong"
              className="w-full rounded-2xl border border-[var(--krakye-border)] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[var(--krakye-purple)]"
            />
            <span className="mt-1 block text-xs text-[var(--krakye-muted)]">
              The teacher sees this in their notification.
            </span>
          </label>
        </div>
      ) : null}
    </Modal>
  );
}

/** Confirms the administrator's approval of a whole class, which moves it to pending release. */
export function ApproveClassModal({
  workflow,
  onClose,
  onDone,
}: {
  workflow: GradeSignoffWorkflow | null;
  onClose: () => void;
  onDone: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const token = getAccessToken();
    if (!token || !workflow) return;
    setBusy(true);
    try {
      await approveGradeSignoff(token, { termId: workflow.termId, classSectionId: workflow.classSectionId });
      toast.success(`${workflow.className} signed off. Results are ready to release.`);
      await onDone();
    } catch (error) {
      toast.error(errorText(error, "That class couldn't be signed off. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={Boolean(workflow)}
      onClose={onClose}
      busy={busy}
      icon={ClipboardCheck}
      title="Admin Sign-off"
      subtitle={workflow ? `${workflow.className} · ${workflow.termName}` : undefined}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={cancelClass}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={confirmClass}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Sign Off
          </button>
        </>
      }
    >
      {workflow ? (
        <p className="text-sm leading-relaxed text-[var(--krakye-muted)]">
          This signs off all {workflow.subjectCount} {workflow.subjectCount === 1 ? 'subject' : 'subjects'} for{' '}
          {workflow.className}. Results stay hidden from parents until you release them, and you can still send a
          review before then.
        </p>
      ) : null}
    </Modal>
  );
}
