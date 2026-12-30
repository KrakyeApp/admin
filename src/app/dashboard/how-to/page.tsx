'use client';

import { CirclePlay, Clock, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { Modal } from '@/components/modal';
import { HOW_TO_CATEGORIES, HOW_TO_GUIDES, youTubeId, type HowToCategory, type HowToGuide } from '@/lib/how-to-guides';

const ALL = 'All' as const;

export default function HowToPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HowToCategory | typeof ALL>(ALL);
  const [watching, setWatching] = useState<HowToGuide | null>(null);

  const guides = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HOW_TO_GUIDES.filter(
      (guide) =>
        (category === ALL || guide.category === category) &&
        (!q || `${guide.title} ${guide.description}`.toLowerCase().includes(q)),
    );
  }, [query, category]);

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <CirclePlay className="w-3.5 h-3.5" />
              Video Guides
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">How To</h1>
            <p className="text-sm text-white/80">Short videos showing how to do everyday tasks in Krakye.</p>
          </div>
        </div>
        <BrandBannerIllustration />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search guides"
            aria-label="Search guides"
            className="h-[38px] w-full rounded-full border border-[var(--krakye-border)] bg-white pl-10 pr-4 text-xs outline-none focus:border-[var(--krakye-purple)]"
          />
        </div>
        <div role="tablist" aria-label="Category" className="flex flex-wrap gap-2">
          {([ALL, ...HOW_TO_CATEGORIES] as const).map((item) => {
            const selected = item === category;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setCategory(item)}
                className={`h-[34px] rounded-full border px-4 text-xs font-semibold transition cursor-pointer ${
                  selected
                    ? 'border-[var(--krakye-purple)] bg-[var(--krakye-purple)]/10 text-[var(--krakye-purple-deep)]'
                    : 'border-[var(--krakye-border)] bg-white text-[var(--krakye-text)] hover:border-[var(--krakye-purple)]/50'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>
      </div>

      {guides.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[var(--krakye-border)] bg-white p-12 text-center">
          <p className="text-sm font-bold text-[var(--krakye-text)]">No guides match your search</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {guides.map((guide) => {
            const ready = Boolean(guide.videoUrl);
            return (
              <button
                key={guide.id}
                type="button"
                disabled={!ready}
                onClick={() => setWatching(guide)}
                className="group flex flex-col rounded-2xl border border-[var(--krakye-border)] bg-white p-4 text-left transition hover:border-[var(--krakye-purple)]/40 hover:shadow-sm disabled:cursor-default disabled:hover:border-[var(--krakye-border)] disabled:hover:shadow-none cursor-pointer"
              >
                <div
                  className={`flex aspect-video w-full items-center justify-center rounded-xl ${
                    ready ? 'bg-[var(--krakye-purple-deep)]' : 'bg-gray-100'
                  }`}
                >
                  {ready ? (
                    <CirclePlay className="h-10 w-10 text-white/90 transition group-hover:scale-110" />
                  ) : (
                    <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-gray-500">
                      Video Coming Soon
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-[var(--krakye-purple)]">{guide.category}</span>
                  {guide.duration ? (
                    <span className="inline-flex items-center gap-1 text-[var(--krakye-muted)]">
                      <Clock className="h-3 w-3" />
                      {guide.duration}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm font-bold text-[var(--krakye-text)]">{guide.title}</p>
                <p className="mt-1 text-xs text-[var(--krakye-muted)]">{guide.description}</p>
              </button>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(watching)}
        onClose={() => setWatching(null)}
        size="xl"
        icon={CirclePlay}
        title={watching?.title ?? ''}
        subtitle={watching?.description}
      >
        {watching?.videoUrl ? <VideoPlayer url={watching.videoUrl} title={watching.title} /> : null}
      </Modal>
    </div>
  );
}

function VideoPlayer({ url, title }: { url: string; title: string }) {
  const id = youTubeId(url);
  return (
    <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
      {id ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="h-full w-full"
        />
      ) : (
        <video src={url} controls autoPlay className="h-full w-full" />
      )}
    </div>
  );
}
