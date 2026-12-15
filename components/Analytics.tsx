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
function redact(pathname: string): { path: string; title: string } {
  const m = pathname.match(/^\/(trace|money)\/[^/]+/);
  if (m) return { path: `/${m[1]}/[wallet]`, title: m[1] === "trace" ? "Trace" : "Spending" };
  return { path: pathname, title: document.title };
}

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
    gtag("event", "page_view");
  }, [pathname]);

  if (!GA_ID) return null;
  return <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />;
}
