import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUserId } from "./lib/auth";

const MAX_TOPICS = 30;
const clean = (topic: string) => topic.trim().replace(/\s+/g, " ").toLowerCase().slice(0, 60);

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const rows = await ctx.db
      .query("userTopicFollows")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(100);
    return rows.map((r) => r.topic);
  },
});

export const follow = mutation({
  args: { topic: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const topic = clean(args.topic);
    if (!/[\p{L}\p{N}]{2}/u.test(topic)) throw new ConvexError("Enter a longer topic.");
    const mine = await ctx.db
      .query("userTopicFollows")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(MAX_TOPICS + 1);
    if (mine.some((r) => r.topic === topic)) return;
    if (mine.length >= MAX_TOPICS) {
      throw new ConvexError(`You can follow up to ${MAX_TOPICS} topics.`);
    }
    await ctx.db.insert("userTopicFollows", { userId, topic, createdAt: Date.now() });
  },
});

export const unfollow = mutation({
  args: { topic: v.string() },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const row = await ctx.db
      .query("userTopicFollows")
      .withIndex("by_user_topic", (q) => q.eq("userId", userId).eq("topic", args.topic))
      .first();
    if (row) await ctx.db.delete(row._id);
  },
});
