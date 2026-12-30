import { useId } from 'react';

/** The Krakye AI mark: the Krakye graduation cap under an AI sparkle, on a gradient tile. */
export function KrakyeAiIcon({ className = 'h-9 w-9' }: { className?: string }) {
  const id = useId();
  const bg = `${id}-bg`;
  const spark = `${id}-spark`;
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3d0fa8" />
          <stop offset="0.6" stopColor="#6d28d9" />
          <stop offset="1" stopColor="#c026d3" />
        </linearGradient>
        <linearGradient id={spark} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#f9a8d4" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill={`url(#${bg})`} />
      <g transform="translate(0 3)">
        <path d="M24 13.5 41 21 24 28.5 7 21Z" fill="#fff" />
        <path d="M13 24.6V31c0 2.9 4.9 5.5 11 5.5S35 33.9 35 31v-6.4l-11 4.9Z" fill="#fff" fillOpacity={0.82} />
        <path d="M24 21h13.2v9.5" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        <rect x="35.8" y="29.6" width="2.8" height="5" rx="1.4" fill="#fff" />
      </g>
      <path
        d="M36.5 4c.7 3.6 2.4 5.3 6 6-3.6.7-5.3 2.4-6 6-.7-3.6-2.4-5.3-6-6 3.6-.7 5.3-2.4 6-6Z"
        fill={`url(#${spark})`}
      />
      <path d="M29 4.5c.3 1.4.9 2 2.3 2.3-1.4.3-2 .9-2.3 2.3-.3-1.4-.9-2-2.3-2.3 1.4-.3 2-.9 2.3-2.3Z" fill="#fde68a" />
    </svg>
  );
}
