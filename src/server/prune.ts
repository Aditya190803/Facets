import { and, lt, lte, or } from "drizzle-orm";
import { intEnv } from "../core/env";
import { DAY_MS, dayKey } from "../core/time";
import type { Db } from "../db/client";
import { stories, usage } from "../db/schema";
import { lockStories } from "./grouping";

/** Stories only one outlet covered are never listed, so they are kept briefly. */
const SINGLE_SOURCE_DAYS = 7;

/** Deletes expired stories, with their articles and alerts, and old usage counters. */
export async function prune(db: Db) {
  const now = Date.now();
  const days = Math.max(SINGLE_SOURCE_DAYS, intEnv("STORY_RETENTION_DAYS", 60));
  return db.transaction(async (tx) => {
    await lockStories(tx);
    const gone = await tx
      .delete(stories)
      .where(
        or(
          lt(stories.lastUpdatedAt, now - days * DAY_MS),
          and(
            lte(stories.outletCount, 1),
            lt(stories.lastUpdatedAt, now - SINGLE_SOURCE_DAYS * DAY_MS),
          ),
        ),
      )
      .returning({ id: stories.id });
    await tx.delete(usage).where(lt(usage.day, dayKey(now - 7 * DAY_MS)));
    return { stories: gone.length };
  });
}
