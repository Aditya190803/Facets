export const FACETS = {
  name: "Facets",
  tagline: "See every side of the story",
  description:
    "See how outlets across the political spectrum cover the same story. Free and open source.",
  repo: "https://github.com/Aditya190803/Facets",
} as const;

/** Canonical origin for metadata, sitemap and share links. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://facets.adityamer.dev").replace(/\/$/, "");
}
