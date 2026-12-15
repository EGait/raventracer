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
