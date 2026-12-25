import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { attachArticle, mergeDuplicates } from "./lib/storyRollup";
import { HOUR_MS } from "./lib/time";

const MAX_BACKOFF_HOURS = 24;
const POLL_SLACK_MS = 5 * 60_000;

/** Enabled feeds, minus those backing off after repeated failures. */
export const dueFeeds = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    const feeds = await ctx.db.query("feeds").collect();
    return feeds
      .filter((f) => {
        if (!f.enabled) return false;
        const fails = f.failCount ?? 0;
        if (fails < 3) return true;
        const waitHours = Math.min(2 ** (fails - 3), MAX_BACKOFF_HOURS);
        return args.now - (f.lastFetchedAt ?? 0) >= waitHours * HOUR_MS - POLL_SLACK_MS;
      })
      .map((f) => ({
        id: f._id,
        outletId: f.outletId,
        url: f.url,
        etag: f.lastEtag,
        lastModified: f.lastModified,
        seen: f.seen ?? [],
        failing: (f.failCount ?? 0) > 0,
      }));
  },
});

export const recordPoll = internalMutation({
  args: {
    feedId: v.id("feeds"),
    error: v.optional(v.string()),
    etag: v.optional(v.string()),
    lastModified: v.optional(v.string()),
    seen: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const feed = await ctx.db.get(args.feedId);
    if (!feed) return;
    const lastFetchedAt = Date.now();
    if (args.error !== undefined) {
      await ctx.db.patch(feed._id, {
        lastFetchedAt,
        lastError: args.error.slice(0, 300),
        failCount: (feed.failCount ?? 0) + 1,
      });
      return;
    }
    await ctx.db.patch(feed._id, {
      lastFetchedAt,
      lastError: undefined,
      failCount: undefined,
      ...(args.seen
        ? { seen: args.seen, lastEtag: args.etag, lastModified: args.lastModified }
        : {}),
    });
  },
});

export const insertArticles = internalMutation({
  args: {
    feedId: v.id("feeds"),
    outletId: v.id("outlets"),
    items: v.array(
      v.object({
        guid: v.string(),
        url: v.string(),
        title: v.string(),
        summary: v.optional(v.string()),
        publishedAt: v.optional(v.number()),
        contentHash: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const outlet = await ctx.db.get(args.outletId);
    if (!outlet) return 0;
    let inserted = 0;
    for (const item of args.items) {
      const known =
        (await ctx.db
          .query("articles")
          .withIndex("by_feed_guid", (q) => q.eq("feedId", args.feedId).eq("guid", item.guid))
          .first()) ??
        (await ctx.db
          .query("articles")
          .withIndex("by_url", (q) => q.eq("url", item.url))
          .first());
      if (known) continue;
      const articleId = await ctx.db.insert("articles", {
        feedId: args.feedId,
        outletId: args.outletId,
        fetchedAt: now,
        ...item,
      });
      await attachArticle(ctx, articleId, outlet, item.title, now);
      inserted++;
    }
    return inserted;
  },
});

export const mergeStories = internalMutation({
  args: {},
  handler: async (ctx) => mergeDuplicates(ctx, 250),
});

/** Popular recent stories that have not been widened by search yet. */
export const storiesToEnrich = internalQuery({
  args: { limit: v.number() },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("storyClusters")
      .withIndex("by_multi", (q) => q.eq("multiSource", true))
      .order("desc")
      .take(60);
    return rows
      .filter((s) => !s.enrichedAt && (s.outletCount ?? 0) >= 3)
      .sort((a, b) => (b.outletCount ?? 0) - (a.outletCount ?? 0))
      .slice(0, args.limit)
      .map((s) => ({
        id: s._id,
        title: s.canonicalTitle,
        outletIds: (s.sources ?? []).map((x) => x.outletId),
      }));
  },
});

export const markEnriched = internalMutation({
  args: { storyId: v.id("storyClusters") },
  handler: async (ctx, args) => {
    if (await ctx.db.get(args.storyId)) {
      await ctx.db.patch(args.storyId, { enrichedAt: Date.now() });
    }
  },
});

export const feedByOutlet = internalQuery({
  args: { externalIds: v.array(v.string()) },
  handler: async (ctx, args) => {
    const out: Record<string, { feedId: Id<"feeds">; outletId: Id<"outlets"> }> = {};
    for (const id of args.externalIds) {
      const feed = await ctx.db
        .query("feeds")
        .withIndex("by_externalId", (q) => q.eq("externalId", `feed-${id}`))
        .first();
      if (feed) out[id] = { feedId: feed._id, outletId: feed.outletId };
    }
    return out;
  },
});
