'use client';

import { StyledSelect } from '@/components/styled-select';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';

import { LifeBuoy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  getSupportTickets,
  updateSupportTicketStatus,
  type SupportTicket,
  type TicketStatus,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

const STATUS_BADGE: Record<TicketStatus, string> = {
  open: 'bg-rose-50 text-rose-700',
  in_progress: 'bg-amber-50 text-amber-700',
  resolved: 'bg-emerald-50 text-emerald-700',
};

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
        <div className="h-40 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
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
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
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
          ))}
        </div>
      )}
    </div>
  );
}
