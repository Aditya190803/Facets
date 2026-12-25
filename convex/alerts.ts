import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

export const listMine = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return { alerts: [], unread: 0 };
    const rows = await ctx.db
      .query("topicAlerts")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .order("desc")
      .take(args.limit ?? 40);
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
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");
    const row = await ctx.db.get(args.id);
    if (!row || row.userId !== identity.subject) throw new Error("Not found");
    if (!row.readAt) await ctx.db.patch(row._id, { readAt: Date.now() });
    return { ok: true };
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");
    const rows = await ctx.db
      .query("topicAlerts")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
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

/** Match recent stories against all topic follows; called after blindspot recompute. */
export const matchTopics = internalMutation({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const follows = await ctx.db.query("userTopicFollows").collect();
    if (follows.length === 0) return { created: 0 };

    const byTopic = new Map<string, string[]>();
    for (const f of follows) {
      const list = byTopic.get(f.topic) ?? [];
      list.push(f.userId);
      byTopic.set(f.topic, list);
    }

    const stories = await ctx.db
      .query("storyClusters")
      .withIndex("by_lastUpdated")
      .order("desc")
      .take(args.limit ?? 80);

    let created = 0;
    for (const story of stories) {
      const hay = (story.searchText ?? story.canonicalTitle).toLowerCase();
      for (const [topic, userIds] of byTopic) {
        if (!hay.includes(topic)) continue;
        for (const userId of userIds) {
          const existing = await ctx.db
            .query("topicAlerts")
            .withIndex("by_user_story_topic", (q) =>
              q
                .eq("userId", userId)
                .eq("storyId", story._id as Id<"storyClusters">)
                .eq("topic", topic),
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
    return { created };
  },
});
