/**
 * Whether next/image may optimise this image. Only the school's Cloudinary account is allowed
 * (see images.remotePatterns in next.config.ts); anything else, such as a blob: preview of a photo
 * being uploaded or a URL from another host, is shown as-is rather than failing.
 * Keep the prefix in step with next.config.ts.
 */
const OPTIMISABLE_PREFIX = 'https://res.cloudinary.com/dewxjdmd2/image/upload/';

export function canOptimizeImage(src: string | null | undefined): boolean {
  return typeof src === 'string' && (src.startsWith(OPTIMISABLE_PREFIX) || src.startsWith('/'));
}
