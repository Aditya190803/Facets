import { and, asc, count, eq, sql } from "drizzle-orm";
import { mentionsPhrase } from "../core/topics";
import { selectStories, type FeedStory, type StoryCard } from "../core/feed";
import { UserError } from "../core/userError";
import type { Db } from "../db/client";
import { outletFollows, outlets, topicFollows } from "../db/schema";

const MAX_TOPICS = 30;
const cleanTopic = (topic: string) =>
  topic.trim().replace(/\s+/g, " ").toLowerCase().slice(0, 60).trim();

/** Ids of the outlets the reader follows. */
export async function followedOutlets(db: Db, userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: outletFollows.outletId })
    .from(outletFollows)
    .where(eq(outletFollows.userId, userId));
  return rows.map((r) => r.id);
}

export async function setFollowing(db: Db, userId: string, outletId: string, following: boolean) {
  if (!following) {
    await db
      .delete(outletFollows)
      .where(and(eq(outletFollows.userId, userId), eq(outletFollows.outletId, outletId)));
    return;
  }
  const [outlet] = await db
    .select({ id: outlets.id })
    .from(outlets)
    .where(eq(outlets.id, outletId));
  if (!outlet) throw new UserError("Outlet not found.");
  await db.insert(outletFollows).values({ userId, outletId }).onConflictDoNothing();
}

export async function followedTopics(db: Db, userId: string): Promise<string[]> {
  const rows = await db
    .select({ topic: topicFollows.topic })
    .from(topicFollows)
    .where(eq(topicFollows.userId, userId))
    .orderBy(asc(topicFollows.createdAt), asc(topicFollows.topic));
  return rows.map((r) => r.topic);
}

export async function followTopic(db: Db, userId: string, input: string) {
  const topic = cleanTopic(input);
  if (!/[\p{L}\p{N}]{2}/u.test(topic)) throw new UserError("Enter a longer topic.");
  await db.transaction(async (tx) => {
    // One reader's requests queue here, so the limit holds when several arrive at once.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`topics:${userId}`}))`);
    const added = await tx
      .insert(topicFollows)
      .values({ userId, topic, createdAt: Date.now() })
      .onConflictDoNothing()
      .returning();
    if (!added.length) return;
    const [{ n }] = await tx
      .select({ n: count() })
      .from(topicFollows)
      .where(eq(topicFollows.userId, userId));
    if (n > MAX_TOPICS) throw new UserError(`You can follow up to ${MAX_TOPICS} topics.`);
  });
}

export async function unfollowTopic(db: Db, userId: string, topic: string) {
  await db
    .delete(topicFollows)
    .where(and(eq(topicFollows.userId, userId), eq(topicFollows.topic, topic)));
}

/** Recent stories from outlets the reader follows or that mention their topics. */
export function storiesFor(
  feed: FeedStory[],
  outletIds: string[],
  topics: string[],
  limit: number,
): StoryCard[] {
  const followed = new Set(outletIds);
  const cards = feed
    .filter(
      (s) =>
        s.outletIds.some((id) => followed.has(id)) ||
        topics.some((t) => mentionsPhrase(s.card.title, t)),
    )
    .map((s) => s.card);
  return selectStories(cards, {}, limit);
}
