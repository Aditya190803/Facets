import { v } from "convex/values";
import { query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireUserId } from "./lib/auth";
import { mentionsPhrase } from "./lib/topics";
import { HOUR_MS } from "./lib/time";

/** Rows scanned for list pages. Bounds the read cost; about two days of news. */
const SCAN = 200;
const HALF_LIFE_MS = 12 * HOUR_MS;

export function toCard(s: Doc<"storyClusters">) {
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
    blindspotSide: (s.blindspotSide as "left" | "right" | undefined) ?? null,
    blindspotReason: s.blindspotReason ?? null,
    sources: (s.sources ?? []).map(({ outletId, name, biasLabel }) => ({
      outletId,
      name,
      biasLabel,
    })),
  };
}

/**
 * Coverage doubles the score as fast as 12 hours of age halves it. Comparing logs keeps
 * the order independent of the current time, so results stay cacheable.
 */
function rank(s: Doc<"storyClusters">): number {
  return Math.log2(Math.max(1, s.outletCount ?? 1)) + s.lastUpdatedAt / HALF_LIFE_MS;
}

function recentMultiSource(ctx: QueryCtx) {
  return ctx.db
    .query("storyClusters")
    .withIndex("by_multi", (q) => q.eq("multiSource", true))
    .order("desc")
    .take(SCAN);
}

export const list = query({
  args: {
    topic: v.optional(v.string()),
    country: v.optional(v.string()),
    sort: v.optional(v.union(v.literal("top"), v.literal("latest"))),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(1, args.limit ?? 40), 100);
    let rows = await recentMultiSource(ctx);
    if (args.topic) rows = rows.filter((s) => s.topics?.includes(args.topic!));
    if (args.country) rows = rows.filter((s) => s.countries?.includes(args.country!));
    if (args.sort !== "latest") rows.sort((a, b) => rank(b) - rank(a));
    return rows.slice(0, limit).map(toCard);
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
    const rows = await ctx.db
      .query("storyClusters")
      .withSearchIndex("search_text", (s) => s.search("searchText", q).eq("multiSource", true))
      .take(Math.min(Math.max(1, args.limit ?? 30), 50));
    return rows.map(toCard);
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
      .query("storyClusters")
      .withSearchIndex("search_text", (q) =>
        q.search("searchText", story.canonicalTitle).eq("multiSource", true),
      )
      .take(5);
    return {
      ...toCard(story),
      articles,
      biasComparison: story.biasCompareSummary ?? null,
      related: related
        .filter((r) => r._id !== story._id)
        .slice(0, 4)
        .map(toCard),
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
    const rows = (await recentMultiSource(ctx)).filter(
      (s) =>
        s.sources?.some((x) => followed.has(x.outletId)) ||
        topics.some((t) => s.sources?.some((x) => mentionsPhrase(x.title, t.topic))),
    );
    rows.sort((a, b) => rank(b) - rank(a));
    return rows.slice(0, Math.min(Math.max(1, args.limit ?? 30), 60)).map(toCard);
  },
});

export const sitemap = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("storyClusters")
      .withIndex("by_multi", (q) => q.eq("multiSource", true))
      .order("desc")
      .take(1000);
    return rows
      .filter((s) => (s.outletCount ?? 0) >= 3)
      .map((s) => ({ slug: s.slug, lastUpdatedAt: s.lastUpdatedAt }));
  },
});
