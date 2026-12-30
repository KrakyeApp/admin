'use client';

import Image from 'next/image';
import { canOptimizeImage } from '@/lib/images';

export interface AvatarStackItem {
  id: string;
  name: string;
  photoUrl?: string | null;
}

interface AvatarStackProps {
  items: AvatarStackItem[];
  maxVisible?: number;
  emptyLabel?: string;
  countLabel?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function AvatarStack({
  items,
  maxVisible = 2,
  emptyLabel = 'None assigned',
  countLabel,
}: AvatarStackProps) {
  if (items.length === 0) {
    return <span className="text-xs text-[var(--krakye-muted)]">{emptyLabel}</span>;
  }

  const visible = items.slice(0, maxVisible);
  const remaining = items.length - visible.length;

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center -space-x-2">
        {visible.map((item) => (
          <span
            key={item.id}
            title={item.name}
            className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[var(--krakye-tint)] text-[10px] font-bold text-[var(--krakye-purple)] shadow-xs"
          >
            {item.photoUrl ? (
              <Image
                src={item.photoUrl}
                alt={item.name}
                fill
                unoptimized={!canOptimizeImage(item.photoUrl)}
                sizes="28px"
                className="object-cover"
              />
            ) : (
              getInitials(item.name)
            )}
          </span>
        ))}
        {remaining > 0 && (
          <span className="relative flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-white bg-purple-100 px-1.5 text-[10px] font-bold text-[var(--krakye-purple)] shadow-xs">
            +{remaining}
          </span>
        )}
      </div>
      {countLabel && (
        <span className="text-xs font-medium text-[var(--krakye-muted)]">
          {items.length} {countLabel}
        </span>
      )}
    </div>
  );
}
