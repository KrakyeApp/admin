'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import { LifeBuoy, Mail, Phone } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  getSupportTickets,
  updateSupportTicketStatus,
  type SupportTicket,
  type TicketStatus,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import NextImage from 'next/image';
import { canOptimizeImage } from '@/lib/images';
import { TableSkeleton } from '@/components/loading-states';

const STATUS_BADGE: Record<TicketStatus, string> = {
  open: 'bg-rose-50 text-rose-700',
  in_progress: 'bg-amber-50 text-amber-700',
  resolved: 'bg-emerald-50 text-emerald-700',
};

const ROLE_LABELS: Record<string, string> = {
  teacher: 'Teacher',
  parent: 'Parent',
  staff: 'Staff',
  school_admin: 'Administrator',
};

const CATEGORY_LABELS: Record<string, string> = {
  technical: 'Technical',
  billing: 'Billing',
  academic: 'Academic',
  general: 'General',
};

/** Who asked for help, with how to reach them and a link to their profile where there is one. */
function Requester({ ticket }: { ticket: SupportTicket }) {
  const person = typeof ticket.createdByUserId === 'string' ? null : ticket.createdByUserId;
  const asked = new Date(ticket.createdAt).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  if (!person) {
    return (
      <p className="border-t border-[var(--krakye-border)]/70 pt-3 text-[11px] text-[var(--krakye-muted)]">
        Asked {asked} · The person who asked is no longer on Krakye
      </p>
    );
  }
  const name = `${person.firstName} ${person.lastName}`.trim();
  const role = ticket.requesterRole ?? null;
  const profileHref =
    role === 'teacher'
      ? `/dashboard/people/teachers/${person._id}`
      : role === 'parent'
        ? `/dashboard/people/parents/${person._id}`
        : null;
  const initials = `${person.firstName[0] ?? ''}${person.lastName[0] ?? ''}`.toUpperCase();
  const nameText = <span className="text-xs font-semibold text-[var(--krakye-text)]">{name}</span>;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--krakye-border)]/70 pt-3">
      <div className="flex items-center gap-2.5">
        {person.photoUrl ? (
          <NextImage src={person.photoUrl} width={32} height={32} unoptimized={!canOptimizeImage(person.photoUrl)} alt={name} className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--krakye-tint)] text-[11px] font-bold text-[var(--krakye-purple)]">
            {initials || '?'}
          </span>
        )}
        <div>
          <div className="flex items-center gap-1.5">
            {profileHref ? (
              <Link href={profileHref} className="hover:underline">
                {nameText}
              </Link>
            ) : (
              nameText
            )}
            {/* Older API versions don't say the role; show nothing rather than guess. */}
            {ticket.requesterRole !== undefined && (
              <span className="rounded-full bg-[var(--krakye-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--krakye-purple)]">
                {role ? ROLE_LABELS[role] : 'No longer at the school'}
              </span>
            )}
          </div>
          <p className="text-[11px] text-[var(--krakye-muted)]">Asked {asked}</p>
        </div>
      </div>
      {person.phone && (
        <a
          href={`tel:${person.phone}`}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--krakye-text)] hover:text-[var(--krakye-purple)]"
        >
          <Phone className="h-3.5 w-3.5 text-[var(--krakye-muted)]" />
          {person.phone}
        </a>
      )}
      {person.email && (
        <a
          href={`mailto:${person.email}`}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--krakye-text)] hover:text-[var(--krakye-purple)]"
        >
          <Mail className="h-3.5 w-3.5 text-[var(--krakye-muted)]" />
          {person.email}
        </a>
      )}
    </div>
  );
}

export default function SupportPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getSupportTickets(token);
      setTickets(res.tickets);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <LifeBuoy className="w-3.5 h-3.5" />
              Help &amp; Support
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Support Helpdesk</h1>
            <p className="text-sm text-white/80">
              Track and resolve support tickets across your school.
            </p>
          </div>
        </div>

  <BrandBannerIllustration />
</div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <TableSkeleton label="Loading tickets..." avatar={false} />
      ) : tickets.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[var(--krakye-border)] p-12 text-center space-y-3">
          <LifeBuoy className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto" />
          <p className="text-sm font-bold text-[var(--krakye-text)]">No support tickets yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div
              key={t._id}
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-[var(--krakye-text)]">{t.subject}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${STATUS_BADGE[t.status]}`}
                  >
                    {t.status.replace('_', ' ')}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-semibold capitalize">
                    {t.priority}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-semibold">
                    {CATEGORY_LABELS[t.category] ?? t.category}
                  </span>
                </div>
                <p className="text-xs text-gray-600">{t.description}</p>
              </div>
              <StyledSelect
                value={t.status}
                onChange={(e) =>
                  void updateSupportTicketStatus(
                    getAccessToken()!,
                    t._id,
                    e.target.value as TicketStatus,
                  ).then(loadData)
                }
                className="rounded-xl border border-[var(--krakye-border)] px-3 py-1.5 text-xs font-semibold bg-white"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </StyledSelect>
              </div>
              <Requester ticket={t} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
