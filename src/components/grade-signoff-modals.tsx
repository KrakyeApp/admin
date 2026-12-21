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

/**
 * Sends a signed-off subject back, with a comment: to its teacher to correct and sign off again,
 * or (once the class teacher has reviewed it) to the class teacher to look at again. The comment
 * joins the subject's review conversation, which both teachers see.
 */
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
  const [to, setTo] = useState<'subject_teacher' | 'class_teacher'>('subject_teacher');
  const [busy, setBusy] = useState(false);

  const classTeacherName = target?.workflow.classTeacher?.name ?? 'The class teacher';
  const canPickClassTeacher = Boolean(target?.subject.canSendBackToClassTeacher);
  const sendTo = canPickClassTeacher ? to : 'subject_teacher';

  function close() {
    setNote('');
    setTo('subject_teacher');
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const token = getAccessToken();
    if (!token || !target || !note.trim()) return;
    const { workflow, subject } = target;
    setBusy(true);
    try {
      await sendBackGradeSignoff(token, {
        termId: workflow.termId,
        classSectionId: workflow.classSectionId,
        subjectId: subject.subjectId,
        to: sendTo,
        note: note.trim(),
      });
      toast.success(
        sendTo === 'class_teacher'
          ? `${subject.subjectName} returned to ${classTeacherName}. They've been notified.`
          : `${subject.subjectName} sent back to ${subject.teacherName}. They've been notified.`,
      );
      setNote('');
      setTo('subject_teacher');
      await onDone();
    } catch (error) {
      toast.error(errorText(error, "It couldn't be sent back. Try again."));
    } finally {
      setBusy(false);
    }
  }

  const option = (value: 'subject_teacher' | 'class_teacher', title: string, body: string) => (
    <label
      className={`flex cursor-pointer gap-3 rounded-2xl border px-3.5 py-3 transition ${
        sendTo === value
          ? 'border-[var(--krakye-purple)] bg-[var(--krakye-tint)]'
          : 'border-[var(--krakye-border)] hover:bg-gray-50'
      }`}
    >
      <input
        type="radio"
        name="send-back-to"
        value={value}
        checked={sendTo === value}
        onChange={() => setTo(value)}
        className="mt-0.5 accent-[var(--krakye-purple)]"
      />
      <span className="space-y-0.5">
        <span className="block text-sm font-semibold text-[var(--krakye-text)]">{title}</span>
        <span className="block text-xs leading-relaxed text-[var(--krakye-muted)]">{body}</span>
      </span>
    </label>
  );

  return (
    <Modal
      open={Boolean(target)}
      onClose={close}
      busy={busy}
      icon={CornerUpLeft}
      title="Send Back for Review"
      subtitle={target ? `${target.subject.subjectName} · ${target.workflow.className}` : undefined}
      onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={close} disabled={busy} className={cancelClass}>
            Cancel
          </button>
          <button type="submit" disabled={busy || !note.trim()} className={confirmClass}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Send Back
          </button>
        </>
      }
    >
      {target ? (
        <div className="space-y-3">
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--krakye-text)]">Send To</span>
            {option(
              'subject_teacher',
              `${target.subject.teacherName} (Subject Teacher)`,
              `They can change these grades again and sign off again, then ${target.workflow.classTeacher?.name ?? 'the class teacher'} reviews it again.`,
            )}
            {canPickClassTeacher
              ? option(
                  'class_teacher',
                  `${classTeacherName} (Class Teacher)`,
                  'They look at it again: approve it, or send it on to the subject teacher. The grades stay locked meanwhile.',
                )
              : null}
          </div>
          {target.workflow.adminSignedAt ? (
            <p className="text-xs text-[var(--krakye-muted)]">The class will need your sign-off again afterwards.</p>
          ) : null}
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-[var(--krakye-text)]">What needs looking at</span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              rows={3}
              required
              placeholder="e.g. Kofi's class test score looks wrong"
              className="w-full rounded-2xl border border-[var(--krakye-border)] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[var(--krakye-purple)]"
            />
            <span className="mt-1 block text-xs text-[var(--krakye-muted)]">
              They get it in a notification, and it stays in the subject&apos;s review comments.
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
