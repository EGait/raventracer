import type { MetadataRoute } from "next";
import { INDEXED_PATHS, SITE_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXED_PATHS.map((path) => ({ url: `${SITE_URL}${path === "/" ? "" : path}`, priority: path === "/" ? 1 : 0.5 }));
}
