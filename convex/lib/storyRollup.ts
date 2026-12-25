import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { BIAS_SCORE, normalizeBiasLabel } from "./biasScale";
import { computeStoryBlindspot, lowFactualityShare } from "./blindspotFormula";
import { expectedCoverage } from "./catalogMix";
import { storyMatchScore } from "./cluster";
import { pickCanonicalTitle } from "./headline";
import { slugify } from "./slug";
import { DAY_MS, dayKey } from "./time";
import { topicsForTitles } from "./topics";

const MAX_SOURCES = 40;
const MAX_COMPARED_TITLES = 12;
const CANDIDATES_PER_DAY = 8;

/**
 * Recomputes everything derived from a story's articles. Counts are per outlet, so
 * one outlet publishing ten updates does not swing the bias bar.
 */
export async function refreshStory(ctx: MutationCtx, storyId: Id<"storyClusters">) {
  const story = await ctx.db.get(storyId);
  if (!story) return;
  const links = await ctx.db
    .query("storyArticles")
    .withIndex("by_story", (q) => q.eq("storyId", storyId))
    .take(200);

  const newest = new Map<Id<"outlets">, Doc<"articles">>();
  const titles: string[] = [];
  for (const link of links) {
    const article = await ctx.db.get(link.articleId);
    if (!article) continue;
    titles.push(article.title);
    const current = newest.get(article.outletId);
    if (!current || article.fetchedAt >= current.fetchedAt) newest.set(article.outletId, article);
  }

  const biasSpread: Record<string, number> = {};
  const factuality: string[] = [];
  const countries: (string | undefined)[] = [];
  const sources: NonNullable<Doc<"storyClusters">["sources"]> = [];
  for (const [outletId, article] of newest) {
    const outlet = await ctx.db.get(outletId);
    if (!outlet) continue;
    biasSpread[outlet.biasLabel] = (biasSpread[outlet.biasLabel] ?? 0) + 1;
    factuality.push(outlet.factuality);
    if (outlet.biasLabel !== "unknown") countries.push(outlet.country);
    sources.push({
      outletId: outlet.externalId,
      name: outlet.name,
      domain: outlet.domain,
      biasLabel: outlet.biasLabel,
      factuality: outlet.factuality,
      title: article.title,
      url: article.url,
    });
  }
  if (!sources.length) return;
  sources.sort(
    (a, b) =>
      BIAS_SCORE[normalizeBiasLabel(a.biasLabel)] - BIAS_SCORE[normalizeBiasLabel(b.biasLabel)] ||
      a.name.localeCompare(b.name),
  );

  const canonicalTitle = pickCanonicalTitle(sources.map((s) => s.title));
  const blindspot = computeStoryBlindspot(
    biasSpread,
    lowFactualityShare(factuality),
    expectedCoverage(countries),
  );
  const words = new Set(
    [canonicalTitle, ...titles, ...sources.map((s) => s.name)].join(" ").split(/\s+/),
  );
  await ctx.db.patch(storyId, {
    canonicalTitle,
    dayKey: dayKey(story.lastUpdatedAt),
    multiSource: sources.length > 1,
    outletCount: sources.length,
    articleCount: titles.length,
    biasSpread,
    sources: sources.slice(0, MAX_SOURCES),
    topics: topicsForTitles(sources.map((s) => s.title)),
    countries: [...new Set(countries.filter((c) => c !== undefined))].sort(),
    blindspotSide: blindspot.side === "none" ? undefined : blindspot.side,
    blindspotReason: blindspot.side === "none" ? undefined : blindspot.reason,
    searchText: [...words].join(" ").slice(0, 2000),
  });
}

/** Finds the best live story for a headline using the search index, not a table scan. */
async function findStory(
  ctx: MutationCtx,
  title: string,
  now: number,
): Promise<Id<"storyClusters"> | null> {
  let best: Id<"storyClusters"> | null = null;
  let bestScore = 0;
  for (const day of [dayKey(now), dayKey(now - DAY_MS)]) {
    const candidates = await ctx.db
      .query("storyClusters")
      .withSearchIndex("search_text", (q) => q.search("searchText", title).eq("dayKey", day))
      .take(CANDIDATES_PER_DAY);
    for (const c of candidates) {
      const titles = c.sources?.slice(0, MAX_COMPARED_TITLES).map((s) => s.title);
      const score = storyMatchScore(title, titles?.length ? titles : [c.canonicalTitle]);
      if (score > bestScore) [best, bestScore] = [c._id, score];
    }
  }
  return best;
}

/** Attaches an article to a matching story, or starts a new one. */
export async function attachArticle(
  ctx: MutationCtx,
  articleId: Id<"articles">,
  title: string,
  now: number,
): Promise<Id<"storyClusters">> {
  let storyId = await findStory(ctx, title, now);
  if (storyId) {
    await ctx.db.patch(storyId, { lastUpdatedAt: now });
  } else {
    const base = slugify(title);
    const clash = await ctx.db
      .query("storyClusters")
      .withIndex("by_slug", (q) => q.eq("slug", base))
      .first();
    storyId = await ctx.db.insert("storyClusters", {
      canonicalTitle: title,
      slug: clash ? `${base}-${articleId.slice(-6)}` : base,
      firstSeenAt: now,
      lastUpdatedAt: now,
    });
  }
  await ctx.db.insert("storyArticles", { storyId, articleId });
  await refreshStory(ctx, storyId);
  return storyId;
}

/**
 * Joins stories that grew separately about one event. Both headlines must fit the other
 * story. The older story survives, and the newer one's link redirects to it.
 */
export async function mergeDuplicates(ctx: MutationCtx, limit: number): Promise<number> {
  const stories = await ctx.db
    .query("storyClusters")
    .withIndex("by_multi", (q) =>
      q.eq("multiSource", true).gte("lastUpdatedAt", Date.now() - 2 * DAY_MS),
    )
    .order("desc")
    .take(limit);
  stories.sort((a, b) => a.firstSeenAt - b.firstSeenAt || a._creationTime - b._creationTime);
  const titles = stories.map((s) =>
    (s.sources ?? []).slice(0, MAX_COMPARED_TITLES).map((x) => x.title),
  );

  const gone = new Set<number>();
  for (let i = 0; i < stories.length; i++) {
    if (gone.has(i)) continue;
    let grew = false;
    for (let j = i + 1; j < stories.length; j++) {
      if (gone.has(j)) continue;
      if (!storyMatchScore(stories[i].canonicalTitle, titles[j])) continue;
      if (!storyMatchScore(stories[j].canonicalTitle, titles[i])) continue;
      await absorb(ctx, stories[i], stories[j]);
      gone.add(j);
      grew = true;
    }
    if (grew) await refreshStory(ctx, stories[i]._id);
  }
  return gone.size;
}

async function absorb(ctx: MutationCtx, keep: Doc<"storyClusters">, drop: Doc<"storyClusters">) {
  const links = await ctx.db
    .query("storyArticles")
    .withIndex("by_story", (q) => q.eq("storyId", drop._id))
    .take(500);
  for (const link of links) await ctx.db.patch(link._id, { storyId: keep._id });
  const redirects = await ctx.db
    .query("storyRedirects")
    .withIndex("by_story", (q) => q.eq("storyId", drop._id))
    .take(200);
  for (const row of redirects) await ctx.db.patch(row._id, { storyId: keep._id });
  await ctx.db.insert("storyRedirects", { slug: drop.slug, storyId: keep._id });
  await ctx.db.delete(drop._id);
  const current = await ctx.db.get(keep._id);
  await ctx.db.patch(keep._id, {
    lastUpdatedAt: Math.max(current?.lastUpdatedAt ?? 0, drop.lastUpdatedAt),
  });
}
