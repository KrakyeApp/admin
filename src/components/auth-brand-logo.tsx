import Image from "next/image";

export function AuthBrandLogo() {
  return (
    <div className="relative z-10 inline-flex w-fit items-center rounded-xl bg-white px-2 py-1">
      <Image
        src="/images/krakye-logo-auth.png"
        alt="Krakye"
        width={175}
        height={50}
        priority
        className="h-10 w-auto"
      />
    </div>
  );
}
