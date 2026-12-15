"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

// Google Analytics 4. Off unless NEXT_PUBLIC_GA_ID (a "G-..." measurement ID) is set at build time.
const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

// Set up the gtag queue on first use. Calls made before gtag.js loads wait in dataLayer, so the first view isn't lost.
function gtag(...args: unknown[]) {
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
 * Wallet addresses are in the URL and the tab title of /trace and /money pages. Those must never reach Google,
 * so page views are sent by hand with the address replaced and the query string dropped.
 */
function redactPath(pathname: string): string {
  const m = pathname.match(/^\/(trace|money)\/[^/]+/);
  return m ? `/${m[1]}/[wallet]` : pathname;
}

function redact(pathname: string): { path: string; title: string } {
  const m = pathname.match(/^\/(trace|money)\//);
  if (m) return { path: redactPath(pathname), title: m[1] === "trace" ? "Trace" : "Spending" };
  return { path: pathname, title: document.title };
}

// ---------------------------------------------------------------------------------------------------------------
// Last line of defence. Settings in the Google Analytics dashboard can make gtag.js send hits of its own: enhanced
// measurement's "page changes based on browser history events" sends a page_view with the real URL (wallet
// included) whenever Next.js touches history, even on a fresh load. So every hit is checked before it leaves:
// page views we didn't send are dropped, and anything shaped like a wallet address is replaced.

const COLLECT = /^https:\/\/([a-z0-9-]+\.)*(google-analytics\.com|analytics\.google\.com)\/g\/collect/;
/** Marks our own page views; gtag.js sends it as ep.raven_pv. */
const OURS = "raven_pv";
const WALLETS = [
  /[1-9A-HJ-NP-Za-km-z]{32,44}/g, // Solana address
  /0x[0-9a-fA-F]{40}/g, // EVM address
  /[1-9A-HJ-NP-Za-km-z]{3,8}…[1-9A-HJ-NP-Za-km-z]{3,8}/g, // the short form shown in titles, e.g. 8WRC…2YfA
];

function cleanText(v: string): string {
  return WALLETS.reduce((s, re) => s.replace(re, "[wallet]"), v);
}

function cleanUrl(v: string): string {
  try {
    const u = new URL(v);
    return cleanText(`${u.origin}${redactPath(u.pathname)}`);
  } catch {
    return cleanText(v);
  }
}

function cleanParams(p: URLSearchParams): string {
  for (const [k, v] of [...p]) p.set(k, k === "dl" || k === "dr" ? cleanUrl(v) : cleanText(v));
  return p.toString();
}

/** Returns the hit to send instead, or null to drop it. A hit holds shared params in its URL and one event per body line. */
export function cleanHit(url: string, body: string): { url: string; body: string } | null {
  const u = new URL(url);
  const shared = u.searchParams;
  const ours = (ev: URLSearchParams) => {
    const en = ev.get("en") ?? shared.get("en");
    return en !== "page_view" || Boolean(ev.get(`ep.${OURS}`) ?? shared.get(`ep.${OURS}`));
  };
  const sep = body.includes("\r\n") ? "\r\n" : "\n";
  const lines = body ? body.split(sep).filter((l) => l !== "") : [];
  let out: string[] = [];
  if (lines.length === 0) {
    if (!ours(new URLSearchParams())) return null;
  } else {
    out = lines.map((l) => new URLSearchParams(l)).filter(ours).map(cleanParams);
    if (out.length === 0) return null;
  }
  u.search = cleanParams(shared);
  return { url: u.toString(), body: out.join(sep) };
}

function installGuard() {
  const w = window as Window & { __ravenGuard?: boolean };
  if (w.__ravenGuard) return;
  w.__ravenGuard = true;

  const beacon = navigator.sendBeacon?.bind(navigator);
  if (beacon) {
    navigator.sendBeacon = (url, data) => {
      const href = String(url);
      if (!COLLECT.test(href)) return beacon(url, data);
      // gtag.js sends text; anything it can't read is dropped rather than sent unchecked.
      if (data != null && typeof data !== "string") return true;
      const hit = cleanHit(href, data ?? "");
      return hit ? beacon(hit.url, hit.body || undefined) : true;
    };
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!COLLECT.test(href)) return realFetch(input, init);
    const body = init?.body;
    if (body != null && typeof body !== "string") return Promise.resolve(new Response(null, { status: 204 }));
    const hit = cleanHit(href, body ?? "");
    if (!hit) return Promise.resolve(new Response(null, { status: 204 }));
    return realFetch(hit.url, { ...init, body: hit.body || undefined });
  };
}

// Before gtag.js can load: the module runs on the client before hydration, the script only after it.
if (typeof window !== "undefined" && GA_ID) installGuard();

/** A referrer from our own site can hold a wallet address too. */
function redactReferrer(referrer: string): string {
  try {
    const u = new URL(referrer);
    return u.origin === window.location.origin ? `${u.origin}${redact(u.pathname).path}` : referrer;
  } catch {
    return "";
  }
}

export function Analytics() {
  const pathname = usePathname();

  useEffect(() => {
    if (!GA_ID) return;
    const { path, title } = redact(pathname);
    // "set" makes these the defaults for every event, including GA's automatic ones (scrolls, outbound clicks),
    // which would otherwise read the real URL.
    gtag("set", {
      page_location: `${window.location.origin}${path}`,
      page_referrer: redactReferrer(document.referrer),
      page_title: title,
    });
    gtag("event", "page_view", { [OURS]: "1" });
  }, [pathname]);

  if (!GA_ID) return null;
  return <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />;
}
