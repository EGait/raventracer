import Image from "next/image";

/** Shield + raven mark. Swaps to the dark-headed variant in light mode. */
export function RavenIcon({ size = 28 }: { size?: number }) {
  const width = Math.round(size * (92 / 96));
  return (
    <>
      <Image src="/raventracer-mark-dark.svg" alt="" width={width} height={size} className="light:hidden" priority />
      <Image src="/raventracer-mark-light.svg" alt="" width={width} height={size} className="hidden light:block" priority />
    </>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <RavenIcon size={30} />
      <span className="whitespace-nowrap font-extrabold tracking-tight">
        Raven Tracer<span className="text-accent">.</span>
      </span>
    </span>
  );
}
