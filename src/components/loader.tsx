import { Loader2 } from 'lucide-react';
import { LoadingCap } from '@/components/loading-states';

/** A spinning loader, in place of "Loading..." text. `block` shows the tossing Krakye cap in a padded area. */
export function Loader({
  size = 'md',
  block = false,
  className = '',
}: {
  size?: 'sm' | 'md';
  block?: boolean;
  className?: string;
}) {
  const icon = (
    <Loader2
      role="status"
      aria-label="Loading"
      className={`${size === 'sm' ? 'w-4 h-4' : 'w-6 h-6'} animate-spin text-purple-500 ${block ? '' : className}`}
    />
  );
  if (!block) return icon;
  return <LoadingCap className={`py-12 ${className}`} />;
}
