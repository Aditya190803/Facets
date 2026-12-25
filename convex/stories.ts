import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireUserId } from "./lib/auth";
import { selectStories, type StoryCard } from "./lib/feed";
import { mentionsPhrase } from "./lib/topics";

/** Stories in the feed: about two days of news. */
const FEED_SIZE = 200;
const NAMES_SHOWN = 4;

function toCard(s: Doc<"storyClusters">): StoryCard {
  return {
    id: s._id,
    slug: s.slug,
    title: s.canonicalTitle,
    firstSeenAt: s.firstSeenAt,
    lastUpdatedAt: s.lastUpdatedAt,
    outletCount: s.outletCount ?? 0,
    articleCount: s.articleCount ?? 0,
    biasSpread: s.biasSpread ?? {},
    topics: s.topics ?? [],
    countries: s.countries ?? [],
    blindspotSide:
      s.blindspotSide === "left" || s.blindspotSide === "right" ? s.blindspotSide : null,
    blindspotReason: s.blindspotReason ?? null,
    sourceNames: (s.sources ?? []).slice(0, NAMES_SHOWN).map((x) => x.name),
  };
}

/** Rewrites the feed document that list pages read instead of 200 stories. */
export const publishFeed = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("storyClusters")
      .withIndex("by_multi", (q) => q.eq("multiSource", true))
      .order("desc")
      .take(FEED_SIZE);
    const stories = rows.map((s) => ({
      card: toCard(s),
      outletIds: (s.sources ?? []).map((x) => x.outletId),
    }));
    const existing = await ctx.db.query("feedSnapshot").first();
    if (existing) await ctx.db.replace(existing._id, { stories });
    else await ctx.db.insert("feedSnapshot", { stories });
  },
});

/** The whole feed, newest first. The web app caches it and filters with `selectStories`. */
export const feed = query({
  args: {},
  handler: async (ctx) => {
    const snapshot = await ctx.db.query("feedSnapshot").first();
    return snapshot?.stories.map((s) => s.card) ?? [];
  },
});

export const blindspots = query({
  args: {
    side: v.optional(v.union(v.literal("left"), v.literal("right"))),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(1, args.limit ?? 30), 60);
    const bySide = (side: string) =>
      ctx.db
        .query("storyClusters")
        .withIndex("by_blindspot", (q) => q.eq("blindspotSide", side))
        .order("desc")
        .take(limit);
    const rows = args.side
      ? await bySide(args.side)
      : [...(await bySide("left")), ...(await bySide("right"))].sort(
          (a, b) => b.lastUpdatedAt - a.lastUpdatedAt,
        );
    return rows.slice(0, limit).map(toCard);
  },
});

export const search = query({
  args: { q: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const q = args.q.trim().slice(0, 200);
    if (q.length < 2) return [];
    const hits = await ctx.db
      .query("storyIndex")
      .withSearchIndex("search_headlines", (s) => s.search("headlines", q).eq("multiSource", true))
      .take(Math.min(Math.max(1, args.limit ?? 30), 50));
    const stories = await Promise.all(hits.map((h) => ctx.db.get(h.storyId)));
    return stories.filter((s) => s !== null).map(toCard);
  },
});

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    let story = await ctx.db
      .query("storyClusters")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();
    if (!story) {
      const redirect = await ctx.db
        .query("storyRedirects")
        .withIndex("by_slug", (q) => q.eq("slug", args.slug))
        .first();
      story = redirect && (await ctx.db.get(redirect.storyId));
    }
    if (!story) return null;

    const links = await ctx.db
      .query("storyArticles")
      .withIndex("by_story", (q) => q.eq("storyId", story._id))
      .take(120);
    const outlets = new Map<string, Doc<"outlets"> | null>();
    const articles = [];
    for (const link of links) {
      const article = await ctx.db.get(link.articleId);
      if (!article) continue;
      if (!outlets.has(article.outletId)) {
        outlets.set(article.outletId, await ctx.db.get(article.outletId));
      }
      const outlet = outlets.get(article.outletId);
      if (!outlet) continue;
      articles.push({
        id: article._id,
        title: article.title,
        summary: article.summary ?? null,
        url: article.url,
        publishedAt: article.publishedAt ?? article.fetchedAt,
        outlet: {
          id: outlet.externalId,
          name: outlet.name,
          domain: outlet.domain,
          biasLabel: outlet.biasLabel,
          factuality: outlet.factuality,
          ownership: outlet.ownershipCategory ?? null,
          country: outlet.country ?? null,
        },
      });
    }
    articles.sort((a, b) => b.publishedAt - a.publishedAt);

    const related = await ctx.db
      .query("storyIndex")
      .withSearchIndex("search_headlines", (q) =>
        q.search("headlines", story.canonicalTitle).eq("multiSource", true),
      )
      .take(5);
    return {
      ...toCard(story),
      articles,
      biasComparison: story.biasCompareSummary ?? null,
      related: related
        .filter((r) => r.storyId !== story._id)
        .slice(0, 4)
        .map((r) => ({ slug: r.slug, title: r.title })),
    };
  },
});

/** Recent stories from outlets the reader follows or that mention their topics. */
export const forYou = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const follows = await ctx.db
      .query("userFollows")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(300);
    const topics = await ctx.db
      .query("userTopicFollows")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(50);
    if (!follows.length && !topics.length) return [];

    const followed = new Set<string>();
    for (const f of follows) {
      const outlet = await ctx.db.get(f.outletId);
      if (outlet) followed.add(outlet.externalId);
    }
    const snapshot = await ctx.db.query("feedSnapshot").first();
    const cards = (snapshot?.stories ?? [])
      .filter(
        (s) =>
          s.outletIds.some((id) => followed.has(id)) ||
          topics.some((t) => mentionsPhrase(s.card.title, t.topic)),
      )
      .map((s) => s.card);
    return selectStories(cards, {}, Math.min(Math.max(1, args.limit ?? 30), 60));
  },
});

export const sitemap = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("storyIndex")
      .withIndex("by_multi", (q) => q.eq("multiSource", true))
      .order("desc")
      .take(1000);
    return rows
      .filter((s) => s.outletCount >= 3)
      .map((s) => ({ slug: s.slug, lastUpdatedAt: s.updatedAt }));
  },
});
