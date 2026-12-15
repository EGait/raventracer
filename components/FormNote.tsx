/** One muted line under a form's button, with a small icon, so both home page cards end their forms the same way. */
export function FormNote({ icon, children }: { icon: "lock" | "shield"; children: React.ReactNode }) {
  return (
    <p className="mt-3 flex items-start gap-1.5 text-xs leading-4 text-muted">
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 translate-y-px" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        {icon === "lock" ? (
          <>
            <rect x="3" y="7" width="10" height="7" rx="1.5" />
            <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
          </>
        ) : (
          <>
            <path d="M8 1.75l5 2v4c0 3.1-2.1 5.4-5 6.5-2.9-1.1-5-3.4-5-6.5v-4l5-2z" strokeLinejoin="round" />
            <path d="M5.75 8l1.6 1.6L10.5 6.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </svg>
      {children}
    </p>
  );
}
