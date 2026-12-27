import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { selectStories, type FeedFilters } from "@/core/feed";
import { getDb } from "@/db/client";
import { MAX_SLUG, TAGS } from "@/lib/tags";
import { findOutletByDomain, listOutlets } from "@/server/outlets";
import * as stories from "@/server/stories";

/**
 * Neon's free plan cannot keep the database awake all month, so pages must not query it on
 * every visit. A feed run marks what it changed as stale through /api/revalidate. These
 * times only matter when that call fails.
 */
const HOUR = 3600;
const LIST = { revalidate: HOUR, tags: [TAGS.all, TAGS.feed] };
const STORY_SECONDS = 6 * HOUR;

/** One cached copy of the feed serves every combination of filters, and every reader. */
export const getFeed = unstable_cache(() => stories.feedStories(getDb()), ["feed"], LIST);

export const getStories = async (filters: FeedFilters, limit: number) =>
  selectStories(
    (await getFeed()).map((s) => s.card),
    filters,
    limit,
  );

export const getBlindspots = unstable_cache(
  (side: "left" | "right" | undefined, limit: number) =>
    stories.blindspotStories(getDb(), side, limit),
  ["blindspots"],
  LIST,
);

export const searchStories = unstable_cache(
  (q: string) => stories.searchStories(getDb(), q),
  ["search"],
  LIST,
);

/** React's cache() lets the page and its metadata share one lookup. */
export const getStory = cache(async (slug: string) => {
  if (slug.length > MAX_SLUG) return null;
  return unstable_cache(() => stories.storyBySlug(getDb(), slug), ["story", slug], {
    revalidate: STORY_SECONDS,
    tags: [TAGS.all, TAGS.story(slug)],
  })();
});

export const getSitemapStories = unstable_cache(
  () => stories.sitemapStories(getDb()),
  ["sitemap"],
  { revalidate: 6 * HOUR, tags: [TAGS.all] },
);

const OUTLETS = { revalidate: 24 * HOUR, tags: [TAGS.all] };

export const getOutlets = unstable_cache(() => listOutlets(getDb()), ["outlets"], OUTLETS);

export const getOutletByDomain = unstable_cache(
  (domain: string) => findOutletByDomain(getDb(), domain),
  ["outlet"],
  OUTLETS,
);
