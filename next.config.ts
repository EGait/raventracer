import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Standard security headers. No full Content-Security-Policy: only frame-ancestors, so it can't block
  // Google Analytics, the inline theme script or anything else the pages load.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // Nobody can show the site inside their own page (clickjacking).
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Links to other sites carry only "raventracer.com", never a page URL with a wallet address in it.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
      // Always fetch the newest service worker, so fixes reach the installed app quickly.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      // Android reads this file to trust the Seeker app and open the site full-screen. Must be JSON, no redirect.
      { source: "/.well-known/assetlinks.json", headers: [{ key: "Content-Type", value: "application/json" }] },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
