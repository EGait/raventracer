"use client";

/** Flips <html data-theme>. Icons are swapped by CSS, so there's no hydration mismatch. */
export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {}
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="rounded-md border border-border p-1.5 text-muted hover:text-foreground"
      aria-label="Toggle light and dark mode"
      title="Toggle light and dark mode"
    >
      {/* sun: shown in dark mode (click for light) */}
      <svg viewBox="0 0 24 24" className="h-4 w-4 light:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      {/* moon: shown in light mode (click for dark) */}
      <svg viewBox="0 0 24 24" className="hidden h-4 w-4 light:block" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
      </svg>
    </button>
  );
}
