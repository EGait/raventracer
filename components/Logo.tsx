type MarkProps = { className?: string; title?: string };

/** Raven head in profile: heavy beak, ragged throat hackles, crimson eye. */
export function RavenMark({ className, title = "Ravenmark" }: MarkProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={title} xmlns="http://www.w3.org/2000/svg">
      <path fill="currentColor" d="M13 15 L27 8.5 L38 11.5 L52 18 L62 25.5 L60.5 28.5 L56 27 L41 29.5 L36.5 34 L38 38.5 L30 39.5 L32 45.5 L23 45.5 L24.5 53 L16 49.5 L12 59 L7 45 L5.5 29 Z" />
      <path d="M39.5 24.5 L57.5 26.2" fill="none" stroke="var(--background)" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="30" cy="18.5" r="3" fill="#e5484d" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <RavenMark className="h-7 w-7" />
      <span className="font-semibold tracking-tight">
        Ravenmark<span className="text-accent">.</span>
      </span>
    </span>
  );
}
