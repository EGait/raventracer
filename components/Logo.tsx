import Image from "next/image";

/** Shield + raven mark (public/ravenmark-mark-dark.svg is for dark backgrounds). */
export function RavenMark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <Image
      src="/ravenmark-mark-dark.svg"
      alt=""
      width={Math.round(size * (92 / 96))}
      height={size}
      className={className}
      priority
    />
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <RavenMark size={30} />
      <span className="font-extrabold tracking-tight">
        Ravenmark<span className="text-accent">.</span>
      </span>
    </span>
  );
}
