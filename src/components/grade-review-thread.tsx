'use client';

import { CircleCheck, CornerUpLeft, Loader2, MessageSquareText, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getGradeReviewThread, type GradeReviewEvent, type GradeReviewRole } from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

export const REVIEW_ROLE_LABEL: Record<GradeReviewRole, string> = {
  subject_teacher: 'Subject Teacher',
  class_teacher: 'Class Teacher',
  admin: 'School Admin',
};

function eventLabel(event: GradeReviewEvent): string {
  if (event.kind === 'signed_off') return 'Signed off';
  if (event.kind === 'reviewed') return 'Reviewed and approved';
  return event.to?.role === 'class_teacher' ? 'Sent back to the class teacher' : 'Sent back to the subject teacher';
}

function formatWhen(value: string): string {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * A subject's sign-off conversation between its teacher, the class teacher and the school: every
 * sign-off, approval and send-back with its comment, oldest first. The teachers see the same in
 * the teacher app. `reloadKey` loads it again after an action on the page.
 */
export function GradeReviewThread({
  termId,
  classSectionId,
  subjectId,
  reloadKey,
}: {
  termId: string;
  classSectionId: string;
  subjectId: string;
  reloadKey: number;
}) {
  const [events, setEvents] = useState<GradeReviewEvent[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    if (!token || !termId) return;
    getGradeReviewThread(token, { termId, classSectionId, subjectId })
      .then((response) => {
        if (cancelled) return;
        setEvents(response.events);
        setError('');
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'The review comments could not be loaded.');
      });
    return () => {
      cancelled = true;
    };
  }, [termId, classSectionId, subjectId, reloadKey]);

  return (
    <div className="rounded-3xl border border-gray-100 bg-white p-4 shadow-sm sm:px-6">
      <div className="mb-4 flex items-center gap-2">
        <MessageSquareText className="h-4 w-4 text-[var(--krakye-purple)]" />
        <h2 className="text-sm font-bold text-gray-900">Review Comments</h2>
        {events?.length ? <span className="text-xs text-[var(--krakye-muted)]">{events.length}</span> : null}
      </div>
      {error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : !events ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--krakye-purple)]" />
        </div>
      ) : events.length === 0 ? (
        <p className="text-sm text-[var(--krakye-muted)]">
          Nothing yet. Sign-offs, approvals and send-backs show here with their comments.
        </p>
      ) : (
        <ol>
          {events.map((event, index) => {
            const sentBack = event.kind === 'sent_back';
            const Icon = sentBack ? CornerUpLeft : event.kind === 'reviewed' ? ShieldCheck : CircleCheck;
            return (
              <li key={event.id} className="flex gap-3">
                <div className="flex w-7 flex-col items-center">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      sentBack ? 'bg-amber-50 text-amber-600' : 'bg-green-50 text-green-600'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {index < events.length - 1 ? <span className="my-1 w-0.5 flex-1 bg-gray-100" /> : null}
                </div>
                <div className="min-w-0 flex-1 pb-5">
                  <p className="text-sm font-semibold text-gray-900">{eventLabel(event)}</p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {event.from.name} · {REVIEW_ROLE_LABEL[event.from.role]} · {formatWhen(event.at)}
                  </p>
                  {event.note ? (
                    <p
                      className={`mt-2 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed text-gray-800 ${
                        sentBack ? 'bg-amber-50' : 'bg-[var(--krakye-tint)]'
                      }`}
                    >
                      {event.note}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
