import { Loader2 } from 'lucide-react';

/** A spinning loader, in place of "Loading..." text. `block` centres it in a padded area. */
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
  return <div className={`flex items-center justify-center py-12 ${className}`}>{icon}</div>;
}
