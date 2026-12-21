"use client";

// Google Analytics 4. Off unless NEXT_PUBLIC_GA_ID (a "G-..." measurement ID) is set at build time.
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

// Set up the gtag queue on first use. Calls made before gtag.js loads wait in dataLayer, so the first view isn't lost.
export function gtag(...args: unknown[]) {
  if (!window.gtag) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      // gtag.js expects the arguments object itself, not an array.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("config", GA_ID, { send_page_view: false });
  }
  window.gtag(...args);
}

/**
 * The custom events we send, and their parameters. Parameters are counts and fixed labels only: never an address,
 * a .sol name, a date someone typed, or an error message (those can contain what was typed).
 * The guard in components/Analytics.tsx also scrubs anything wallet-shaped before a hit leaves the browser.
 */
type Events = {
  /** A trace was started. `source` says where from; `input` whether an address or a .sol name was typed. */
  trace_start: { source: "form" | "example" | "date_shortcut" | "graph"; input?: InputKind; has_date: boolean };
  /** A spending lookup was started. */
  spending_start: { source: "form" | "example"; input?: InputKind };
  /** A home page form rejected what was typed, or a .sol name didn't resolve. */
  lookup_error: { form: "trace" | "spending"; reason: "invalid" | "name_not_found" };
  /** A trace finished and was shown. */
  trace_complete: { transfers: number; wallets: number; endpoints: number; bridges: number; exchanges: number; seconds: number };
  /** A trace failed: it ran too long, the server broke, or the server turned the request down (e.g. a bad wallet). */
  trace_failed: { reason: "timeout" | "server" | "rejected" };
  /** Download PDF or Download CSV was pressed. */
  report_download: { format: "pdf" | "csv"; report: "trace" | "spending" };
  /** An example wallet on the home page was clicked. */
  example_click: { target: "trace" | "spending" };
  /** A different time period was picked on a spending page. */
  spending_period: { days: number };
};

export type InputKind = "address" | "sol_name";

/** Whether the typed text was a .sol name or an address. */
export function inputKind(typed: string): InputKind {
  return /\.sol$/i.test(typed.trim()) ? "sol_name" : "address";
}

/** Sends a custom event. Does nothing when analytics is off, and never throws. */
export function track<E extends keyof Events>(name: E, params: Events[E]) {
  if (!GA_ID || typeof window === "undefined") return;
  try {
    gtag("event", name, params);
  } catch {
    // Analytics must never break the page.
  }
}
