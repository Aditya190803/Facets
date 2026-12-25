import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/brand";
import { getSitemapStories } from "@/lib/stories";

export const dynamic = "force-dynamic";

const PAGES = ["", "/blindspot", "/sources", "/verify", "/about", "/methodology", "/legal"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const stories = await getSitemapStories();
  return [
    ...PAGES.map((path) => ({ url: `${base}${path}` })),
    ...stories.map((s) => ({
      url: `${base}/story/${encodeURIComponent(s.slug)}`,
      lastModified: new Date(s.lastUpdatedAt),
    })),
  ];
}
