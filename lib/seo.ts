import type { Metadata } from "next";
import { alt as ogAlt, size as ogSize } from "@/app/opengraph-image";

// Every Vercel build (production and previews) uses the real domain for links and previews; local dev uses localhost.
export const SITE_URL = process.env.VERCEL ? "https://raventracer.com" : "http://localhost:3000";

export const SITE_NAME = "Raven Tracer";

export const SITE_DESCRIPTION =
  "See where your Solana money goes: what your wallet is worth, what you spend the most on, and where stolen funds ended up.";

/** The public pages search engines should list. Wallet result pages are noindex and stay out. */
export const INDEXED_PATHS = ["/", "/about", "/report", "/privacy", "/terms"] as const;

/**
 * Canonical URL and og:url for one public page. Next merges metadata shallowly, so a page that sets
 * openGraph replaces the layout's whole openGraph (preview image included): this repeats the shared fields to keep them.
 */
export function pageMetadata(
  path: (typeof INDEXED_PATHS)[number],
  { title, description = SITE_DESCRIPTION }: { title?: string; description?: string } = {},
): Metadata {
  return {
    ...(title && { title }),
    ...(description !== SITE_DESCRIPTION && { description }),
    alternates: { canonical: path },
    openGraph: {
      siteName: SITE_NAME,
      type: "website",
      url: path,
      title: title ? `${title} · ${SITE_NAME}` : SITE_NAME,
      description,
      images: [{ url: "/opengraph-image", alt: ogAlt, ...ogSize, type: "image/png" }],
    },
  };
}
