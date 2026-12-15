import type { MetadataRoute } from "next";

/**
 * Makes the site installable, and is what the Android app (a Trusted Web Activity built with Bubblewrap,
 * for the Solana dApp Store on Seeker) reads for its name, colours and icons.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Raven Tracer",
    short_name: "Raven Tracer",
    description: "See where your Solana money goes: what your wallet is worth, what you spend on, and where stolen funds ended up.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "en",
    categories: ["finance", "utilities"],
    // The site opens in its light theme; the dark brand colour matches the app icon.
    background_color: "#f7f6f2",
    theme_color: "#0e0f13",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
