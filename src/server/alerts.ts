import { and, count, desc, eq, gt, gte, isNull } from "drizzle-orm";
import { mentionsPhrase } from "../core/topics";
import type { Db } from "../db/client";
import { stories, topicAlerts, topicFollows } from "../db/schema";

const INSERT_BATCH = 1000;

export async function listAlerts(db: Db, userId: string, limit = 40) {
  return db
    .select({
      id: topicAlerts.id,
      topic: topicAlerts.topic,
      storySlug: stories.slug,
      storyTitle: stories.title,
      createdAt: topicAlerts.createdAt,
      readAt: topicAlerts.readAt,
    })
    .from(topicAlerts)
    .innerJoin(stories, eq(stories.id, topicAlerts.storyId))
    .where(eq(topicAlerts.userId, userId))
    .orderBy(desc(topicAlerts.createdAt), desc(topicAlerts.id))
    .limit(limit);
}

export async function unreadAlerts(db: Db, userId: string): Promise<number> {
  const [{ n }] = await db
    .select({ n: count() })
    .from(topicAlerts)
    .where(and(eq(topicAlerts.userId, userId), isNull(topicAlerts.readAt)));
  return n;
}

/** Marks one of the reader's own alerts read, or all of them. */
export async function markAlertsRead(db: Db, userId: string, id?: number) {
  await db
    .update(topicAlerts)
    .set({ readAt: Date.now() })
    .where(
      and(
        eq(topicAlerts.userId, userId),
        isNull(topicAlerts.readAt),
        id === undefined ? undefined : eq(topicAlerts.id, id),
      ),
    );
}

/** Alerts followers when a recently updated story mentions their topic. Never repeats one. */
export async function matchTopics(db: Db, since: number): Promise<number> {
  const follows = await db
    .select({ userId: topicFollows.userId, topic: topicFollows.topic })
    .from(topicFollows);
  if (!follows.length) return 0;
  const usersByTopic = Map.groupBy(follows, (f) => f.topic);

  const recent = await db
    .select({ id: stories.id, title: stories.title, sources: stories.sources })
    .from(stories)
    .where(and(gt(stories.outletCount, 1), gte(stories.lastUpdatedAt, since)))
    .orderBy(desc(stories.lastUpdatedAt))
    .limit(500);

  const now = Date.now();
  const alerts = recent.flatMap((story) => {
    const titles = [story.title, ...story.sources.map((s) => s.title)].join(" . ");
    return [...usersByTopic]
      .filter(([topic]) => mentionsPhrase(titles, topic))
      .flatMap(([topic, users]) =>
        users.map(({ userId }) => ({ userId, topic, storyId: story.id, createdAt: now })),
      );
  });
  let created = 0;
  for (let i = 0; i < alerts.length; i += INSERT_BATCH) {
    const added = await db
      .insert(topicAlerts)
      .values(alerts.slice(i, i + INSERT_BATCH))
      .onConflictDoNothing()
      .returning({ id: topicAlerts.id });
    created += added.length;
  }
  return created;
}
