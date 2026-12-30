'use client';

import Image from 'next/image';
import { Calendar, Megaphone, Users } from 'lucide-react';
import { sanitizeRichHtml, stripHtml } from './rich-text-editor';
import type { AnnouncementAudience, AnnouncementCategory } from '@/lib/api-client';
import { canOptimizeImage } from '@/lib/images';

const CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  general: 'General',
  academic: 'Academic',
  fee: 'Fee Reminder',
  event: 'Event',
  urgent: 'Urgent',
};

const CATEGORY_COLORS: Record<AnnouncementCategory, string> = {
  general: 'bg-gray-100 text-gray-700',
  academic: 'bg-purple-50 text-[var(--krakye-purple)]',
  fee: 'bg-amber-50 text-amber-800',
  event: 'bg-emerald-50 text-emerald-700',
  urgent: 'bg-red-50 text-red-700',
};

const AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  all: 'Everyone',
  teachers: 'Teachers',
  parents: 'Parents',
  class: 'Specific Class',
  individual: 'Individual',
};

interface NewsArticlePreviewProps {
  title: string;
  body: string;
  category: AnnouncementCategory;
  audience: AnnouncementAudience;
  classNameLabel?: string;
  coverImagePreview: string | null;
}

export function NewsArticlePreview({
  title,
  body,
  category,
  audience,
  classNameLabel,
  coverImagePreview,
}: NewsArticlePreviewProps) {
  const audienceText =
    audience === 'class' && classNameLabel ? classNameLabel : AUDIENCE_LABELS[audience];
  const hasBody = stripHtml(body).length > 0;

  return (
    <article className="rounded-3xl bg-white border border-[var(--krakye-border)] overflow-hidden shadow-xs">
      {coverImagePreview ? (
        <div className="relative aspect-[16/7] w-full bg-purple-950">
          <Image
            src={coverImagePreview}
            alt={title ? `${title} cover preview` : 'Cover preview'}
            fill
            unoptimized={!canOptimizeImage(coverImagePreview)}
            sizes="(max-width: 896px) 100vw, 896px"
            className="object-cover"
          />
        </div>
      ) : (
        <div className="h-36 w-full bg-gradient-to-br from-[var(--krakye-purple-deep)] to-indigo-900 flex items-center justify-center text-white/80">
          <Megaphone className="h-10 w-10" />
        </div>
      )}

      <div className="p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`px-3 py-1 rounded-full font-semibold ${CATEGORY_COLORS[category]}`}
          >
            {CATEGORY_LABELS[category]}
          </span>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-purple-50 text-[var(--krakye-purple)] font-medium">
            <Users className="w-3.5 h-3.5" />
            {audienceText}
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--krakye-muted)] ml-auto">
            <Calendar className="w-3.5 h-3.5" />
            Preview · {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--krakye-text)] leading-tight">
          {title.trim() || 'Untitled news story'}
        </h1>

        {hasBody ? (
          <div
            className="text-sm sm:text-base text-[var(--krakye-text)]/90 leading-relaxed space-y-3 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_blockquote]:border-l-4 [&_blockquote]:border-purple-300 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-gray-600 [&_a]:text-[var(--krakye-purple)] [&_a]:underline"
            dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(body) }}
          />
        ) : (
          <p className="text-sm italic text-[var(--krakye-muted)]">
            No story content written yet.
          </p>
        )}
      </div>
    </article>
  );
}
