'use client';

import { ConfirmModal } from '@/components/confirm-modal';
import { NewsArticlePreview } from '@/components/news-article-preview';
import { RichTextEditor, sanitizeRichHtml, stripHtml } from '@/components/rich-text-editor';
import { StyledSelect } from '@/components/styled-select';
import {
  ApiClientError,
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
import { getAccessToken } from '@/lib/auth-storage';
import {
  ArrowLeft,
  Calendar,
  Eye,
  ImagePlus,
  Megaphone,
  Pencil,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from '@/lib/toast';
import { canOptimizeImage } from '@/lib/images';
import { LoadingCap } from '@/components/loading-states';

const CATEGORY_BADGE: Record<AnnouncementCategory, string> = {
  general: 'bg-gray-100 text-gray-700',
  academic: 'bg-purple-50 text-[var(--krakye-purple)]',
  fee: 'bg-emerald-50 text-emerald-700',
  event: 'bg-blue-50 text-blue-700',
  urgent: 'bg-rose-50 text-rose-700',
};

export default function NewsDetailPage() {
  const params = useParams<{ newsId: string }>();
  const router = useRouter();
  const newsId = params?.newsId ?? '';

  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [classes, setClasses] = useState<ClassSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit mode state
  const [editing, setEditing] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [classSectionId, setClassSectionId] = useState('');
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [coverImagePreview, setCoverImagePreview] = useState<string | null>(null);
  const [coverImageInputKey, setCoverImageInputKey] = useState(0);
  const [saving, setSaving] = useState(false);

  // Delete confirm
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadArticle = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !newsId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [annRes, clsRes] = await Promise.all([
        getAnnouncements(token),
        getClasses(token),
      ]);
      const found = annRes.announcements.find((a) => a._id === newsId) ?? null;
      setAnnouncement(found);
      setClasses(clsRes.classes);
      if (found) {
        setTitle(found.title);
        setBody(found.body);
        setCategory(found.category);
        setAudience(found.audience);
        setClassSectionId(found.classSectionId ?? '');
        setCoverImagePreview(found.imageUrl ?? null);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load news story');
    } finally {
      setLoading(false);
    }
  }, [newsId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadArticle());
  }, [loadArticle]);

  const className = useMemo(() => {
    if (!announcement?.classSectionId) return '';
    return classes.find((c) => c._id === announcement.classSectionId)?.name ?? '';
  }, [announcement, classes]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !announcement || !title.trim() || !stripHtml(body)) return;
    setSaving(true);
    setError(null);
    try {
      const uploadedUrl = coverImage ? (await uploadImage(token, coverImage)).url : undefined;
      const { announcement: updated } = await updateAnnouncement(token, announcement._id, {
        title: title.trim(),
        body: body.trim(),
        imageUrl: uploadedUrl ?? coverImagePreview,
        category,
        audience,
        classSectionId: audience === 'class' ? classSectionId : null,
      });
      setAnnouncement(updated);
      setCoverImage(null);
      setCoverImagePreview(updated.imageUrl ?? null);
      setPreviewMode(false);
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to update news story');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const token = getAccessToken();
    if (!token || !announcement) return;
    setDeleting(true);
    try {
      await deleteAnnouncement(token, announcement._id);
      router.push('/dashboard/news');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete news story');
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/dashboard/news"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to School News
        </Link>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl bg-white border border-[var(--krakye-border)] py-24 flex items-center justify-center">
          <LoadingCap className="py-0" />
        </div>
      ) : !announcement ? (
        <div className="rounded-3xl bg-white border border-[var(--krakye-border)] p-12 text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--krakye-text)]">News story not found</p>
          <Link
            href="/dashboard/news"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--krakye-purple)] hover:underline"
          >
            Return to School News
          </Link>
        </div>
      ) : editing ? (
        <form
          onSubmit={handleSave}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 sm:p-8 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-lg font-bold text-[var(--krakye-text)]">Edit News Story</h1>
            <div className="flex items-center gap-2">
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
              <button
                type="button"
                onClick={() => {
                  setPreviewMode(false);
                  setEditing(false);
                  setTitle(announcement.title);
                  setBody(announcement.body);
                  setCategory(announcement.category);
                  setAudience(announcement.audience);
                  setClassSectionId(announcement.classSectionId ?? '');
                  setCoverImage(null);
                  setCoverImagePreview(announcement.imageUrl ?? null);
                }}
                className="px-4 py-1.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>

          {previewMode ? (
            <NewsArticlePreview
              title={title}
              body={body}
              category={category}
              audience={audience}
              classNameLabel={
                classSectionId
                  ? classes.find((c) => c._id === classSectionId)?.name
                  : undefined
              }
              coverImagePreview={coverImagePreview}
            />
          ) : (
            <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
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
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Story Content</label>
            <RichTextEditor
              value={body}
              onChange={setBody}
              placeholder="Write your news story..."
              minHeightClass="min-h-[240px]"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold">Cover image (optional)</span>
            <input
              id="edit-cover-image-upload"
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
              htmlFor="edit-cover-image-upload"
              className={`group relative flex w-full cursor-pointer flex-col justify-center overflow-hidden rounded-2xl border border-dashed transition ${
                coverImagePreview
                  ? 'aspect-[16/7] border-transparent bg-gray-100'
                  : 'min-h-40 items-center border-[var(--krakye-border)] bg-[#faf9fc] px-5 py-8 text-center hover:border-[var(--krakye-purple)] hover:bg-purple-50/40'
              }`}
            >
              {coverImagePreview ? (
                <>
                  <Image
                    src={coverImagePreview}
                    alt="Cover preview"
                    fill
                    unoptimized={!canOptimizeImage(coverImagePreview)}
                    sizes="100vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                  <span className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-[var(--krakye-text)] shadow-sm">
                    <ImagePlus className="h-4 w-4" />
                    Change image
                  </span>
                </>
              ) : (
                <span className="flex flex-col items-center">
                  <ImagePlus className="h-6 w-6 text-[var(--krakye-purple)] mb-2" />
                  <span className="text-xs font-semibold text-[var(--krakye-text)]">
                    Add a cover image
                  </span>
                </span>
              )}
            </label>
            {coverImagePreview && (
              <button
                type="button"
                onClick={() => {
                  setCoverImage(null);
                  setCoverImagePreview(null);
                  setCoverImageInputKey((k) => k + 1);
                }}
                className="text-xs font-medium text-[var(--krakye-muted)] underline hover:text-red-600 cursor-pointer"
              >
                Remove cover image
              </button>
            )}
          </div>
            </>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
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
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      ) : (
        <article className="rounded-3xl bg-white border border-[var(--krakye-border)] overflow-hidden shadow-xs">
          {announcement.imageUrl ? (
            <div className="relative aspect-[16/7] w-full bg-purple-950">
              <Image
                src={announcement.imageUrl}
                alt={`${announcement.title} cover`}
                fill
                unoptimized={!canOptimizeImage(announcement.imageUrl)}
                sizes="(max-width: 896px) 100vw, 896px"
                className="object-cover"
              />
            </div>
          ) : (
            <div className="h-36 w-full bg-gradient-to-br from-[var(--krakye-purple-deep)] to-indigo-900 flex items-center justify-center text-white/80">
              <Megaphone className="h-10 w-10" />
            </div>
          )}

          <div className="p-6 sm:p-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${CATEGORY_BADGE[announcement.category]}`}
                >
                  {announcement.category}
                </span>
                <span className="px-3 py-1 rounded-full bg-gray-100 text-gray-700 text-xs font-semibold capitalize">
                  {announcement.audience === 'class' && className
                    ? className
                    : announcement.audience === 'all'
                      ? 'Everyone'
                      : announcement.audience}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--krakye-muted)] ml-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {new Date(announcement.publishedAt).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--krakye-purple)] text-white text-xs font-semibold hover:opacity-95 transition cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit story
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--krakye-text)] leading-tight">
              {announcement.title}
            </h1>

            <div
              className="text-sm sm:text-base text-gray-700 leading-relaxed space-y-3 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-gray-900 [&_h3]:mt-5 [&_h3]:mb-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:space-y-1 [&_blockquote]:border-l-4 [&_blockquote]:border-purple-300 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-gray-600 [&_a]:text-[var(--krakye-purple)] [&_a]:underline"
              dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(announcement.body) }}
            />
          </div>
        </article>
      )}

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete News Story"
        description={`Are you sure you want to delete "${announcement?.title ?? 'this story'}"? This cannot be undone.`}
        confirmLabel="Delete"
        busyLabel="Deleting..."
        busy={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
