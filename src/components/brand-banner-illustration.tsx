import Image from 'next/image';

export function BrandBannerIllustration() {
  return (
    <Image
      src="/images/students-banner.jpg"
      alt=""
      aria-hidden="true"
      width={1024}
      height={1024}
      sizes="40vw"
      className="krakye-banner-illustration"
    />
  );
}
