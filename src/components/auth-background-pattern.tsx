import Image from "next/image";

export function AuthBackgroundPattern() {
  return (
    <Image
      src="/images/brand/krakye-auth-cap-pattern.png"
      alt=""
      fill
      unoptimized
      sizes="(max-width: 768px) 100vw, 42vw"
      priority
      className="pointer-events-none object-cover object-right opacity-[0.16]"
    />
  );
}
