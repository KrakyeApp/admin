'use client';

import { LifeBuoy, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  createSupportTicket,
  getSupportTickets,
  updateSupportTicketStatus,
  type SupportTicket,
  type TicketCategory,
  type TicketPriority,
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

  const [showForm, setShowForm] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory>('general');
  const [priority, setPriority] = useState<TicketPriority>('medium');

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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !subject.trim() || !description.trim()) return;
    setError(null);
    try {
      await createSupportTicket(token, {
        subject: subject.trim(),
        description: description.trim(),
        category,
        priority,
      });
      setSubject('');
      setDescription('');
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create ticket');
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[var(--krakye-purple)] text-xs font-bold cursor-pointer self-start sm:self-auto"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showForm ? 'Close' : 'New Ticket'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Subject</label>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief issue summary"
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
              >
                <option value="general">General</option>
                <option value="technical">Technical</option>
                <option value="billing">Billing</option>
                <option value="academic">Academic</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Submit Ticket
            </button>
          </div>
        </form>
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
              <select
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
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
