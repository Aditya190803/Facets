import type { Infer } from "convex/values";
import type { storyCard } from "../schema";
import { HOUR_MS } from "./time";

export type StoryCard = Infer<typeof storyCard>;
export type FeedFilters = { topic?: string; country?: string; sort?: "top" | "latest" };

const HALF_LIFE_MS = 12 * HOUR_MS;

/**
 * Coverage doubles the score as fast as 12 hours of age halves it. Comparing logs keeps
 * the order independent of the current time, so results stay cacheable.
 */
function rank(s: StoryCard): number {
  return Math.log2(Math.max(1, s.outletCount)) + s.lastUpdatedAt / HALF_LIFE_MS;
}

/** Filters and orders the feed. Expects stories newest first, as the snapshot stores them. */
export function selectStories(stories: StoryCard[], filters: FeedFilters, limit: number) {
  const { topic, country, sort } = filters;
  const rows = stories.filter(
    (s) => (!topic || s.topics.includes(topic)) && (!country || s.countries.includes(country)),
  );
  if (sort !== "latest") rows.sort((a, b) => rank(b) - rank(a));
  return rows.slice(0, limit);
}
