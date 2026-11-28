'use client';

import { Megaphone, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncements,
  getClasses,
  type Announcement,
  type AnnouncementAudience,
  type AnnouncementCategory,
  type ClassSection,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

const CATEGORY_BADGE: Record<AnnouncementCategory, string> = {
  general: 'bg-gray-100 text-gray-700',
  academic: 'bg-purple-50 text-[var(--krakye-purple)]',
  fee: 'bg-emerald-50 text-emerald-700',
  event: 'bg-blue-50 text-blue-700',
  urgent: 'bg-rose-50 text-rose-700',
};

export default function MessagingPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [audienceFilter, setAudienceFilter] = useState<'all' | AnnouncementAudience>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [classSectionId, setClassSectionId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [annRes, clsRes] = await Promise.all([
        getAnnouncements(token),
        getClasses(token),
      ]);
      setAnnouncements(annRes.announcements);
      setClasses(clsRes.classes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load announcements');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !title.trim() || !body.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await createAnnouncement(token, {
        title: title.trim(),
        body: body.trim(),
        category,
        audience,
        ...(audience === 'class' && classSectionId ? { classSectionId } : {}),
      });
      setTitle('');
      setBody('');
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to publish announcement');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const token = getAccessToken();
    if (!token) return;
    try {
      await deleteAnnouncement(token, id);
      setAnnouncements((prev) => prev.filter((a) => a._id !== id));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete announcement');
    }
  }

  const filtered =
    audienceFilter === 'all'
      ? announcements
      : announcements.filter((a) => a.audience === audienceFilter);

  return (
    <div className="space-y-6">
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <Megaphone className="w-3.5 h-3.5" />
              Announcements &amp; Messaging
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">Messages &amp; Notices</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Publish school-wide notices, class updates, and parent-teacher communications.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm self-start sm:self-auto"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showForm ? 'Close' : 'New Announcement'}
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
          onSubmit={handlePublish}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 space-y-4 shadow-xs"
        >
          <h2 className="text-base font-bold text-[var(--krakye-text)]">Publish Notice</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. PTA Meeting & Mid-Term Break Notice"
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
              >
                <option value="general">General</option>
                <option value="academic">Academic</option>
                <option value="fee">Fee Reminder</option>
                <option value="event">Event</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Audience</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
              >
                <option value="all">Everyone</option>
                <option value="teachers">Teachers</option>
                <option value="parents">Parents</option>
                <option value="class">Specific Class</option>
              </select>
            </div>
            {audience === 'class' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Class</label>
                <select
                  required
                  value={classSectionId}
                  onChange={(e) => setClassSectionId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="">Select class...</option>
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1">Message</label>
              <textarea
                required
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write your announcement..."
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        </form>
      )}

      <div className="flex items-center gap-2 overflow-x-auto">
        {(['all', 'teachers', 'parents', 'class'] as const).map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAudienceFilter(a)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
              audienceFilter === a
                ? 'bg-[var(--krakye-purple)] text-white'
                : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)]'
            }`}
          >
            {a === 'all' ? 'All Notices' : a}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-40 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-12 text-center text-xs text-[var(--krakye-muted)]">
          No announcements published yet.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((ann) => (
            <div
              key={ann._id}
              className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex items-start justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-[var(--krakye-text)]">{ann.title}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${CATEGORY_BADGE[ann.category]}`}
                  >
                    {ann.category}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-semibold capitalize">
                    {ann.audience}
                  </span>
                </div>
                <p className="text-xs text-gray-600 whitespace-pre-line">{ann.body}</p>
                <p className="text-[11px] text-[var(--krakye-muted)]">
                  Published {new Date(ann.publishedAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleDelete(ann._id)}
                aria-label="Delete announcement"
                className="p-2 rounded-xl text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
