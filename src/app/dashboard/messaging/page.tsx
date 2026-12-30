'use client';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { ConfirmModal } from '@/components/confirm-modal';
import { NewsArticlePreview } from '@/components/news-article-preview';
import { RichTextEditor, stripHtml } from '@/components/rich-text-editor';
import { StyledSelect } from '@/components/styled-select';
import {
  ApiClientError,
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncements,
  getClasses,
  updateAnnouncement,
  uploadImage,
  type Announcement,
  type AnnouncementAudience,
  type AnnouncementCategory,
  type ClassSection,
} from '@/lib/api-client';
import { Modal } from '@/components/modal';
import { getAccessToken } from '@/lib/auth-storage';
import {
  ArrowRight,
  Calendar,
  Eye,
  ImagePlus,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from '@/lib/toast';
import { canOptimizeImage } from '@/lib/images';
import { CardGridSkeleton } from '@/components/loading-states';

const CATEGORY_BADGE: Record<AnnouncementCategory, string> = {
  general: 'bg-gray-100 text-gray-700',
  academic: 'bg-purple-50 text-[var(--krakye-purple)]',
  fee: 'bg-emerald-50 text-emerald-700',
  event: 'bg-blue-50 text-blue-700',
  urgent: 'bg-rose-50 text-rose-700',
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function MessagingPage() {
  const router = useRouter();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [audienceFilter, setAudienceFilter] = useState<'all' | AnnouncementAudience>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [coverImagePreview, setCoverImagePreview] = useState<string | null>(null);
  const [coverImageInputKey, setCoverImageInputKey] = useState(0);
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [classSectionId, setClassSectionId] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  useEffect(() => {
    if (!coverImagePreview || !coverImagePreview.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(coverImagePreview);
  }, [coverImagePreview]);

  const classById = useMemo(
    () => new Map(classes.map((c) => [c._id, c.name])),
    [classes],
  );

  function closeNewsForm() {
    setShowForm(false);
    setPreviewMode(false);
    setEditingAnnouncement(null);
  }

  function openCreateForm() {
    setEditingAnnouncement(null);
    setTitle('');
    setBody('');
    setCoverImage(null);
    setCoverImagePreview(null);
    setCategory('general');
    setAudience('all');
    setClassSectionId('');
    setPreviewMode(false);
    setShowForm(true);
  }

  function openEditForm(announcement: Announcement) {
    setEditingAnnouncement(announcement);
    setTitle(announcement.title);
    setBody(announcement.body);
    setCoverImage(null);
    setCoverImagePreview(announcement.imageUrl ?? null);
    setCategory(announcement.category);
    setAudience(announcement.audience);
    setClassSectionId(announcement.classSectionId ?? '');
    setPreviewMode(false);
    setShowForm(true);
  }

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !title.trim() || !stripHtml(body)) return;
    setSaving(true);
    setError(null);
    try {
      const imageUrl = coverImage ? (await uploadImage(token, coverImage)).url : undefined;
      if (editingAnnouncement) {
        await updateAnnouncement(token, editingAnnouncement._id, {
          title: title.trim(),
          body: body.trim(),
          imageUrl: imageUrl ?? coverImagePreview,
          category,
          audience,
          classSectionId: audience === 'class' ? classSectionId : null,
        });
      } else {
        await createAnnouncement(token, {
          title: title.trim(),
          body: body.trim(),
          ...(imageUrl ? { imageUrl } : {}),
          category,
          audience,
          ...(audience === 'class' && classSectionId ? { classSectionId } : {}),
        });
      }
      setTitle('');
      setBody('');
      setCoverImage(null);
      setCoverImagePreview(null);
      setCoverImageInputKey((key) => key + 1);
      setShowForm(false);
      setPreviewMode(false);
      setEditingAnnouncement(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to publish news update');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const token = getAccessToken();
    if (!token) return;
    setDeleting(true);
    try {
      await deleteAnnouncement(token, deleteTarget._id);
      setAnnouncements((prev) => prev.filter((a) => a._id !== deleteTarget._id));
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete news update');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return announcements.filter((a) => {
      if (audienceFilter !== 'all' && a.audience !== audienceFilter) return false;
      if (!q) return true;
      const hay = `${a.title} ${stripHtml(a.body)} ${a.category} ${a.audience}`.toLowerCase();
      return hay.includes(q);
    });
  }, [announcements, audienceFilter, searchQuery]);

  const leadStory = filtered[0] ?? null;
  const gridStories = filtered.slice(1);

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <Megaphone className="w-3.5 h-3.5" />
              News &amp; Stories
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">School News</h1>
            <p className="text-sm text-white/80 max-w-xl">
              Publish rich school stories, notices, and updates for parents, teachers, and classes.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-purple)] text-xs font-bold transition cursor-pointer shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            New News Update
          </button>
        </div>

        <BrandBannerIllustration />
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Modal
        open={showForm}
        onClose={closeNewsForm}
        busy={saving}
        size="xl"
        icon={Megaphone}
        title={editingAnnouncement ? 'Edit news update' : 'New news update'}
        subtitle="Share news with parents and staff."
      >
        <form
          onSubmit={handlePublish}
          className="space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[var(--krakye-text)]">
              {editingAnnouncement ? 'Edit news update' : 'Publish a school story'}
            </h2>
            <div className="inline-flex items-center rounded-full border border-[var(--krakye-border)] bg-gray-50 p-1">
              <button
                type="button"
                onClick={() => setPreviewMode(false)}
                className={`px-3.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                  !previewMode
                    ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                    : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
                }`}
              >
                Write
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode(true)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                  previewMode
                    ? 'bg-white text-[var(--krakye-purple)] shadow-xs'
                    : 'text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Preview
              </button>
            </div>
          </div>

          {previewMode ? (
            <NewsArticlePreview
              title={title}
              body={body}
              category={category}
              audience={audience}
              classNameLabel={classSectionId ? classById.get(classSectionId) : undefined}
              coverImagePreview={coverImagePreview}
            />
          ) : (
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
              <StyledSelect
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
              >
                <option value="general">General</option>
                <option value="academic">Academic</option>
                <option value="fee">Fee Reminder</option>
                <option value="event">Event</option>
                <option value="urgent">Urgent</option>
              </StyledSelect>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Audience</label>
              <StyledSelect
                value={audience}
                onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
              >
                <option value="all">Everyone</option>
                <option value="teachers">Teachers</option>
                <option value="parents">Parents</option>
                <option value="class">Specific Class</option>
              </StyledSelect>
            </div>
            {audience === 'class' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Class</label>
                <StyledSelect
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
                </StyledSelect>
              </div>
            )}
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold mb-1.5">Story Content</label>
              <RichTextEditor
                value={body}
                onChange={setBody}
                placeholder="Write your news update..."
              />
            </div>
            <div className="sm:col-span-3 space-y-1.5">
              <span className="block text-xs font-semibold">Cover image (optional)</span>
              <input
                id="cover-image-upload"
                key={coverImageInputKey}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/svg+xml"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0] ?? null;
                  setCoverImage(file);
                  setCoverImagePreview(file ? URL.createObjectURL(file) : null);
                }}
                className="peer sr-only"
              />
              <label
                htmlFor="cover-image-upload"
                className={`group relative flex w-full cursor-pointer flex-col justify-center overflow-hidden rounded-2xl border border-dashed transition peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--krakye-purple)] ${
                  coverImagePreview
                    ? 'aspect-[16/7] border-transparent bg-gray-100'
                    : 'min-h-44 items-center border-[var(--krakye-border)] bg-[#faf9fc] px-5 py-8 text-center hover:border-[var(--krakye-purple)] hover:bg-purple-50/40'
                }`}
              >
                {coverImagePreview ? (
                  <>
                    <Image
                      src={coverImagePreview}
                      alt="Selected cover image preview"
                      fill
                      unoptimized={!canOptimizeImage(coverImagePreview)}
                      sizes="100vw"
                      className="object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
                      <div className="min-w-0 text-white">
                        <p className="text-sm font-semibold">Cover image</p>
                        <p className="truncate text-xs text-white/80">
                          {coverImage?.name ?? (editingAnnouncement?.imageUrl ? 'Current cover image' : '')}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-[var(--krakye-text)] shadow-sm">
                        <ImagePlus className="h-4 w-4" />
                        Change image
                      </span>
                    </div>
                  </>
                ) : (
                  <span className="flex flex-col items-center">
                    <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-100 text-[var(--krakye-purple)]">
                      <ImagePlus className="h-6 w-6" />
                    </span>
                    <span className="text-sm font-semibold text-[var(--krakye-text)]">Add a cover image</span>
                    <span className="mt-1 text-xs text-[var(--krakye-muted)]">
                      Choose a wide image to appear on the school news story
                    </span>
                    <span className="mt-4 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[var(--krakye-purple)] shadow-sm">
                      Browse images
                    </span>
                  </span>
                )}
              </label>
              {coverImagePreview ? (
                <button
                  type="button"
                  onClick={() => {
                    setCoverImage(null);
                    setCoverImagePreview(null);
                    setCoverImageInputKey((key) => key + 1);
                  }}
                  className="text-xs font-medium text-[var(--krakye-muted)] underline underline-offset-2 hover:text-red-600 cursor-pointer"
                >
                  Remove cover image
                </button>
              ) : null}
            </div>
          </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setPreviewMode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[var(--krakye-border)] bg-white hover:bg-gray-50 text-xs font-semibold text-[var(--krakye-text)] cursor-pointer transition"
            >
              <Eye className="w-3.5 h-3.5" />
              {previewMode ? 'Back to editor' : 'Preview'}
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                !title.trim() ||
                !stripHtml(body) ||
                (audience === 'class' && !classSectionId)
              }
              className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : editingAnnouncement ? 'Save changes' : 'Publish'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Audience Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          {(['all', 'teachers', 'parents', 'class'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAudienceFilter(a)}
              className={`px-4 py-2 rounded-full text-xs font-semibold capitalize whitespace-nowrap transition cursor-pointer ${
                audienceFilter === a
                  ? 'bg-[var(--krakye-purple)] text-white shadow-xs'
                  : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
              }`}
            >
              {a === 'all' ? 'All News' : a}
            </button>
          ))}
        </div>

        <div className="relative min-w-[230px] flex-1 sm:flex-initial sm:w-72">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search news stories..."
            className="w-full pl-9 pr-4 py-2 bg-white border border-[var(--krakye-border)] rounded-full text-xs focus:outline-none focus:border-[var(--krakye-purple)]"
          />
        </div>
      </div>

      {loading ? (
        <CardGridSkeleton count={6} label="Loading news..." className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" />
      ) : !leadStory ? (
        <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-12 text-center text-xs text-[var(--krakye-muted)]">
          {announcements.length === 0
            ? 'No school news published yet.'
            : 'No news stories match your search or audience filter.'}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Featured Lead Story */}
          <article
            role="link"
            tabIndex={0}
            onClick={() => router.push(`/dashboard/news/${leadStory._id}`)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                router.push(`/dashboard/news/${leadStory._id}`);
              }
            }}
            className="group rounded-3xl bg-white border border-[var(--krakye-border)] overflow-hidden hover:border-[var(--krakye-purple)]/50 hover:shadow-md transition cursor-pointer grid grid-cols-1 lg:grid-cols-12"
          >
            <div className="relative lg:col-span-6 min-h-[220px] lg:min-h-[280px] bg-purple-950 overflow-hidden">
              {leadStory.imageUrl ? (
                <Image
                  src={leadStory.imageUrl}
                  alt={leadStory.title}
                  fill
                  unoptimized={!canOptimizeImage(leadStory.imageUrl)}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover group-hover:scale-[1.02] transition-transform duration-300"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--krakye-purple-deep)] to-indigo-900 text-white/80">
                  <Megaphone className="h-12 w-12" />
                </div>
              )}
              <span className="absolute top-4 left-4 px-3 py-1 rounded-full bg-white/90 backdrop-blur-xs text-[var(--krakye-purple)] text-[11px] font-bold">
                Featured Story
              </span>
            </div>

            <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${CATEGORY_BADGE[leadStory.category]}`}
                  >
                    {leadStory.category}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-semibold capitalize">
                    {leadStory.audience === 'class' && leadStory.classSectionId
                      ? classById.get(leadStory.classSectionId) ?? 'Class'
                      : leadStory.audience === 'all'
                        ? 'Everyone'
                        : leadStory.audience}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--krakye-muted)]">
                    <Calendar className="w-3 h-3" />
                    {formatDate(leadStory.publishedAt)}
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-bold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] transition-colors leading-snug">
                  {leadStory.title}
                </h2>

                <p className="text-sm text-gray-600 line-clamp-3 leading-relaxed">
                  {stripHtml(leadStory.body)}
                </p>
              </div>

              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-between pt-4 border-t border-gray-100"
              >
                <span
                  onClick={() => router.push(`/dashboard/news/${leadStory._id}`)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-purple)] group-hover:underline cursor-pointer"
                >
                  Read full story
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditForm(leadStory)}
                    aria-label="Edit news update"
                    className="p-2 rounded-full text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] hover:bg-purple-50 transition cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(leadStory)}
                    aria-label="Delete news update"
                    className="p-2 rounded-full text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </article>

          {/* Editorial Blog Grid */}
          {gridStories.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {gridStories.map((ann) => (
                <article
                  key={ann._id}
                  role="link"
                  tabIndex={0}
                  onClick={() => router.push(`/dashboard/news/${ann._id}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      router.push(`/dashboard/news/${ann._id}`);
                    }
                  }}
                  className="group rounded-3xl bg-white border border-[var(--krakye-border)] overflow-hidden hover:border-[var(--krakye-purple)]/50 hover:shadow-md transition cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-[16/9] w-full bg-purple-950 overflow-hidden">
                      {ann.imageUrl ? (
                        <Image
                          src={ann.imageUrl}
                          alt={ann.title}
                          fill
                          unoptimized={!canOptimizeImage(ann.imageUrl)}
                          sizes="(max-width: 768px) 100vw, 33vw"
                          className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-purple-700 to-indigo-900 text-white/80">
                          <Megaphone className="h-8 w-8" />
                        </div>
                      )}
                      <span
                        className={`absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-semibold capitalize shadow-xs ${CATEGORY_BADGE[ann.category]}`}
                      >
                        {ann.category}
                      </span>
                    </div>

                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--krakye-muted)]">
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-semibold capitalize">
                          {ann.audience === 'class' && ann.classSectionId
                            ? classById.get(ann.classSectionId) ?? 'Class'
                            : ann.audience === 'all'
                              ? 'Everyone'
                              : ann.audience}
                        </span>
                        <span>{formatDate(ann.publishedAt)}</span>
                      </div>

                      <h3 className="text-base font-bold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] transition-colors line-clamp-2 leading-snug">
                        {ann.title}
                      </h3>

                      <p className="text-xs text-gray-600 line-clamp-3 leading-relaxed">
                        {stripHtml(ann.body)}
                      </p>
                    </div>
                  </div>

                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="px-5 py-3.5 border-t border-gray-100 flex items-center justify-between"
                  >
                    <span
                      onClick={() => router.push(`/dashboard/news/${ann._id}`)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--krakye-purple)] group-hover:underline cursor-pointer"
                    >
                      Read story
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditForm(ann)}
                        aria-label="Edit news update"
                        className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] hover:bg-purple-50 transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ann)}
                        aria-label="Delete news update"
                        className="p-1.5 rounded-full text-[var(--krakye-muted)] hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete News Story"
        description={`Are you sure you want to delete "${deleteTarget?.title ?? 'this story'}"? This cannot be undone.`}
        confirmLabel="Delete"
        busyLabel="Deleting..."
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
