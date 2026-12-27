/** Cache tags shared by the cached readers and the revalidation route. */
export const TAGS = {
  /** Lists that change with every feed run. */
  feed: "feed",
  /** Everything that comes from the database. */
  all: "database",
  story: (slug: string) => `story:${slug}`,
};

/** Longer slugs cannot exist, and Next.js ignores tags over 256 characters. */
export const MAX_SLUG = 200;
