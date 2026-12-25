import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../convex/_generated/api";
import { selectStories, type FeedFilters } from "../../convex/lib/feed";

/** Feeds are polled every 30 minutes, so a shared cache absorbs nearly all traffic. */
const REVALIDATE_SECONDS = 600;

function client() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) throw new Error("NEXT_PUBLIC_CONVEX_URL is not set. See docs/LOCAL_DEV.md.");
  return new ConvexHttpClient(url);
}

/** One cached copy of the feed serves every combination of filters. */
const getFeed = unstable_cache(() => client().query(api.stories.feed, {}), ["stories.feed"], {
  revalidate: REVALIDATE_SECONDS,
});

export const getStories = async (filters: FeedFilters, limit: number) =>
  selectStories(await getFeed(), filters, limit);

export const getBlindspots = unstable_cache(
  (side: "left" | "right" | undefined, limit: number) =>
    client().query(api.stories.blindspots, { side, limit }),
  ["stories.blindspots"],
  { revalidate: REVALIDATE_SECONDS },
);

export const searchStories = unstable_cache(
  (q: string) => client().query(api.stories.search, { q }),
  ["stories.search"],
  { revalidate: REVALIDATE_SECONDS },
);

/** React's cache() lets the page and its metadata share one lookup. */
export const getStory = cache(
  unstable_cache(
    (slug: string) => client().query(api.stories.getBySlug, { slug }),
    ["stories.getBySlug"],
    { revalidate: REVALIDATE_SECONDS },
  ),
);

export const getSitemapStories = unstable_cache(
  () => client().query(api.stories.sitemap, {}),
  ["stories.sitemap"],
  { revalidate: 21600 },
);

export const getOutlets = unstable_cache(
  () => client().query(api.outlets.list, {}),
  ["outlets.list"],
  { revalidate: 3600 },
);

export const getOutletByDomain = unstable_cache(
  (domain: string) => client().query(api.outlets.byDomain, { domain }),
  ["outlets.byDomain"],
  { revalidate: 3600 },
);
