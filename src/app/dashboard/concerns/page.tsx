'use client';

import { MessageCircleWarning, MessageSquareReply, Phone } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { StyledSelect } from '@/components/styled-select';
import {
  ApiClientError,
  getConcerns,
  updateConcern,
  type Concern,
  type ConcernStatus,
  type ConcernTopic,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { TableSkeleton } from '@/components/loading-states';

const TOPIC_LABEL: Record<ConcernTopic, string> = {
  performance: 'Performance',
  attendance: 'Attendance',
  other: 'Something Else',
};

const STATUS_LABEL: Record<ConcernStatus, string> = {
  open: 'Open',
  in_progress: 'Looking Into It',
  resolved: 'Resolved',
};

const STATUS_BADGE: Record<ConcernStatus, string> = {
  open: 'bg-rose-50 text-rose-700',
  in_progress: 'bg-amber-50 text-amber-700',
  resolved: 'bg-emerald-50 text-emerald-700',
};

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Open ones first, newest first within each. */
function sorted(concerns: Concern[]): Concern[] {
  const rank = (status: ConcernStatus) => (status === 'resolved' ? 1 : 0);
  return [...concerns].sort((a, b) => rank(a.status) - rank(b.status) || b.createdAt.localeCompare(a.createdAt));
}

function Initials({ first, last, photoUrl }: { first: string; last: string; photoUrl?: string }) {
  if (photoUrl) {
    return <NextImage src={photoUrl} width={40} height={40} unoptimized={!canOptimizeImage(photoUrl)} alt={`${first} ${last}`} className="h-10 w-10 rounded-full object-cover" />;
  }
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--krakye-tint)] text-xs font-bold text-[var(--krakye-purple)]">
      {`${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase() || '?'}
    </span>
  );
}

function ConcernCard({ concern, onSaved }: { concern: Concern; onSaved: (concern: Concern) => void }) {
  const [replyText, setReplyText] = useState(concern.reply?.text ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const replyChanged = replyText.trim() !== '' && replyText.trim() !== (concern.reply?.text ?? '');
  const student = concern.student;
  const parent = concern.parent;

  async function save(payload: { status?: ConcernStatus; reply?: string }) {
    const token = getAccessToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const { concern: next } = await updateConcern(token, concern._id, payload);
      onSaved(next);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--krakye-border)] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {student ? <Initials first={student.firstName} last={student.lastName} photoUrl={student.photoUrl} /> : null}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {student ? (
                <Link
                  href={`/dashboard/people/students/${student._id}`}
                  className="text-sm font-bold text-[var(--krakye-text)] hover:underline"
                >
                  {student.firstName} {student.lastName}
                </Link>
              ) : (
                <span className="text-sm font-bold text-[var(--krakye-text)]">A pupil no longer at the school</span>
              )}
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[concern.status]}`}>
                {STATUS_LABEL[concern.status]}
              </span>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                {TOPIC_LABEL[concern.topic]}
              </span>
            </div>
            <p className="text-[11px] text-[var(--krakye-muted)]">
              {[concern.className, concern.classTeacherName ? `Class Teacher: ${concern.classTeacherName}` : null, `Raised ${formatDate(concern.createdAt)}`]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
        <StyledSelect
          value={concern.status}
          disabled={saving}
          onChange={(e) => void save({ status: e.target.value as ConcernStatus })}
          className="rounded-xl border border-[var(--krakye-border)] bg-white px-3 py-1.5 text-xs font-semibold"
        >
          <option value="open">Open</option>
          <option value="in_progress">Looking Into It</option>
          <option value="resolved">Resolved</option>
        </StyledSelect>
      </div>

      <p className="whitespace-pre-line text-sm text-[var(--krakye-text)]">{concern.message}</p>

      {parent ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="text-[var(--krakye-muted)]">
            From{' '}
            <Link href={`/dashboard/people/parents/${parent._id}`} className="font-semibold text-[var(--krakye-text)] hover:underline">
              {parent.firstName} {parent.lastName}
            </Link>
          </span>
          {parent.phone ? (
            <a href={`tel:${parent.phone}`} className="inline-flex items-center gap-1.5 text-[var(--krakye-text)] hover:text-[var(--krakye-purple)]">
              <Phone className="h-3.5 w-3.5 text-[var(--krakye-muted)]" />
              {parent.phone}
            </a>
          ) : null}
        </div>
      ) : null}

      {concern.reply ? (
        <div className="space-y-1 rounded-xl bg-[var(--krakye-tint)] p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--krakye-purple)]">
            <MessageSquareReply className="h-3.5 w-3.5" />
            {concern.reply.byName ?? 'The school'} replied · {formatDate(concern.reply.at)}
          </p>
          <p className="whitespace-pre-line text-sm text-[var(--krakye-text)]">{concern.reply.text}</p>
        </div>
      ) : null}

      <div className="space-y-2 border-t border-[var(--krakye-border)]/70 pt-4">
        <textarea
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="Write a reply the parent will see in their app."
          className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm outline-none focus:border-[var(--krakye-purple)]"
        />
        <div className="flex items-center justify-end gap-3">
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
          <button
            type="button"
            disabled={!replyChanged || saving}
            onClick={() => void save({ reply: replyText.trim() })}
            className="rounded-full bg-[var(--krakye-purple)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {concern.reply ? 'Update Reply' : 'Send Reply'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ConcernsPage() {
  const [concerns, setConcerns] = useState<Concern[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getConcerns(token);
      setConcerns(sorted(res.concerns));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load concerns');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const replace = (next: Concern) =>
    setConcerns((current) => current.map((concern) => (concern._id === next._id ? next : concern)));

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner overflow-hidden rounded-3xl bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              <MessageCircleWarning className="h-3.5 w-3.5" />
              People
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-white">Parent Concerns</h1>
            <p className="text-sm text-white/80">
              What parents have raised about their children. The class teacher sees these too.
            </p>
          </div>
        </div>
        <BrandBannerIllustration />
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {loading ? (
        <TableSkeleton label="Loading concerns..." />
      ) : concerns.length === 0 ? (
        <div className="space-y-3 rounded-3xl border border-dashed border-[var(--krakye-border)] bg-white p-12 text-center">
          <MessageCircleWarning className="mx-auto h-8 w-8 text-[var(--krakye-purple)]/60" />
          <p className="text-sm font-bold text-[var(--krakye-text)]">No concerns yet</p>
          <p className="text-xs text-[var(--krakye-muted)]">Concerns parents raise in the Parent app show here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {concerns.map((concern) => (
            <ConcernCard key={concern._id} concern={concern} onSaved={replace} />
          ))}
        </div>
      )}
    </div>
  );
}
