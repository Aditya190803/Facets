import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireUserId } from "./lib/auth";
import { mentionsPhrase } from "./lib/topics";

const MAX_FOLLOWS = 5000;
const MAX_ALERTS_PER_RUN = 2000;

export const listMine = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return { alerts: [], unread: 0 };
    const rows = await ctx.db
      .query("topicAlerts")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .order("desc")
      .take(Math.min(args.limit ?? 40, 100));
    const unread = rows.filter((r) => !r.readAt).length;
    return {
      unread,
      alerts: rows.map((r) => ({
        id: r._id,
        topic: r.topic,
        storySlug: r.storySlug,
        storyTitle: r.storyTitle,
        createdAt: r.createdAt,
        readAt: r.readAt ?? null,
      })),
    };
  },
});

export const markRead = mutation({
  args: { id: v.id("topicAlerts") },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const row = await ctx.db.get(args.id);
    if (!row || row.userId !== userId) throw new ConvexError("Alert not found");
    if (!row.readAt) await ctx.db.patch(row._id, { readAt: Date.now() });
    return { ok: true };
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const rows = await ctx.db
      .query("topicAlerts")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(100);
    const now = Date.now();
    let n = 0;
    for (const row of rows) {
      if (!row.readAt) {
        await ctx.db.patch(row._id, { readAt: now });
        n++;
      }
    }
    return { marked: n };
  },
});

/** Alerts followers when a story from this ingest run mentions their topic. */
export const matchTopics = internalMutation({
  args: { since: v.number() },
  handler: async (ctx, args) => {
    const follows = await ctx.db.query("userTopicFollows").take(MAX_FOLLOWS);
    if (!follows.length) return 0;
    const usersByTopic = new Map<string, string[]>();
    for (const f of follows) {
      usersByTopic.set(f.topic, [...(usersByTopic.get(f.topic) ?? []), f.userId]);
    }

    const stories = await ctx.db
      .query("storyClusters")
      .withIndex("by_multi", (q) => q.eq("multiSource", true).gte("lastUpdatedAt", args.since))
      .order("desc")
      .take(100);

    let created = 0;
    for (const story of stories) {
      const titles = [story.canonicalTitle, ...(story.sources ?? []).map((s) => s.title)].join(
        " . ",
      );
      for (const [topic, userIds] of usersByTopic) {
        if (!mentionsPhrase(titles, topic)) continue;
        for (const userId of userIds) {
          if (created >= MAX_ALERTS_PER_RUN) return created;
          const existing = await ctx.db
            .query("topicAlerts")
            .withIndex("by_user_story_topic", (q) =>
              q.eq("userId", userId).eq("storyId", story._id).eq("topic", topic),
            )
            .first();
          if (existing) continue;
          await ctx.db.insert("topicAlerts", {
            userId,
            topic,
            storyId: story._id,
            storySlug: story.slug,
            storyTitle: story.canonicalTitle,
            createdAt: Date.now(),
          });
          created++;
        }
      }
    }
    return created;
  },
});
