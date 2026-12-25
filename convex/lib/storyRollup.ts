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

const MAX_COMPARED_TITLES = 12;
const CANDIDATES_PER_DAY = 8;

type Source = NonNullable<Doc<"storyClusters">["sources"]>[number];
type Outlet = Doc<"outlets">;

const toSource = (outlet: Outlet, title: string): Source => ({
  outletId: outlet.externalId,
  name: outlet.name,
  biasLabel: outlet.biasLabel,
  factuality: outlet.factuality,
  country: outlet.country,
  title,
});

/**
 * Writes everything derived from a story's sources. Counts are per outlet, so one
 * outlet publishing ten updates does not swing the bias bar.
 */
async function writeRollup(
  ctx: MutationCtx,
  story: Pick<Doc<"storyClusters">, "_id" | "slug">,
  sources: Source[],
  articleCount: number,
  updatedAt: number,
) {
  sources.sort(
    (a, b) =>
      BIAS_SCORE[normalizeBiasLabel(a.biasLabel)] - BIAS_SCORE[normalizeBiasLabel(b.biasLabel)] ||
      a.name.localeCompare(b.name),
  );
  const biasSpread: Record<string, number> = {};
  for (const s of sources) biasSpread[s.biasLabel] = (biasSpread[s.biasLabel] ?? 0) + 1;
  const countries = sources.filter((s) => s.biasLabel !== "unknown").map((s) => s.country);
  const titles = sources.map((s) => s.title);
  const canonicalTitle = pickCanonicalTitle(titles);
  const blindspot = computeStoryBlindspot(
    biasSpread,
    lowFactualityShare(sources.map((s) => s.factuality)),
    expectedCoverage(countries),
  );
  const multiSource = sources.length > 1;

  await ctx.db.patch(story._id, {
    canonicalTitle,
    lastUpdatedAt: updatedAt,
    multiSource,
    outletCount: sources.length,
    articleCount,
    biasSpread,
    sources,
    topics: topicsForTitles(titles),
    countries: [...new Set(countries.filter((c) => c !== undefined))].sort(),
    blindspotSide: blindspot.side === "none" ? undefined : blindspot.side,
    blindspotReason: blindspot.side === "none" ? undefined : blindspot.reason,
    searchText: undefined,
  });

  const entry = {
    storyId: story._id,
    slug: story.slug,
    title: canonicalTitle,
    headlines: titles.slice(0, MAX_COMPARED_TITLES).join("\n"),
    day: dayKey(updatedAt),
    multiSource,
    outletCount: sources.length,
    updatedAt,
  };
  const existing = await indexEntry(ctx, story._id);
  if (existing) await ctx.db.patch(existing._id, entry);
  else await ctx.db.insert("storyIndex", entry);
}

const indexEntry = (ctx: MutationCtx, storyId: Id<"storyClusters">) =>
  ctx.db
    .query("storyIndex")
    .withIndex("by_story", (q) => q.eq("storyId", storyId))
    .unique();

export async function removeFromIndex(ctx: MutationCtx, storyId: Id<"storyClusters">) {
  const entry = await indexEntry(ctx, storyId);
  if (entry) await ctx.db.delete(entry._id);
}

/** Rebuilds a story from its articles: after a merge, or when ratings change. */
export async function refreshStory(ctx: MutationCtx, storyId: Id<"storyClusters">) {
  const story = await ctx.db.get(storyId);
  if (!story) return;
  const links = await ctx.db
    .query("storyArticles")
    .withIndex("by_story", (q) => q.eq("storyId", storyId))
    .take(200);

  const newest = new Map<Id<"outlets">, Doc<"articles">>();
  let articleCount = 0;
  for (const link of links) {
    const article = await ctx.db.get(link.articleId);
    if (!article) continue;
    articleCount++;
    const current = newest.get(article.outletId);
    if (!current || article.fetchedAt >= current.fetchedAt) newest.set(article.outletId, article);
  }
  const sources: Source[] = [];
  for (const [outletId, article] of newest) {
    const outlet = await ctx.db.get(outletId);
    if (outlet) sources.push(toSource(outlet, article.title));
  }
  if (sources.length) await writeRollup(ctx, story, sources, articleCount, story.lastUpdatedAt);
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
      .query("storyIndex")
      .withSearchIndex("search_headlines", (q) => q.search("headlines", title).eq("day", day))
      .take(CANDIDATES_PER_DAY);
    for (const c of candidates) {
      const score = storyMatchScore(title, c.headlines.split("\n"));
      if (score > bestScore) [best, bestScore] = [c.storyId, score];
    }
  }
  return best;
}

/**
 * Attaches an article to a matching story, or starts a new one. Updates the story from
 * its stored sources, so the cost does not grow with the number of articles.
 */
export async function attachArticle(
  ctx: MutationCtx,
  articleId: Id<"articles">,
  outlet: Outlet,
  title: string,
  now: number,
): Promise<void> {
  const matchId = await findStory(ctx, title, now);
  const match = matchId && (await ctx.db.get(matchId));
  const source = toSource(outlet, title);
  if (match) {
    await ctx.db.insert("storyArticles", { storyId: match._id, articleId });
    const others = (match.sources ?? []).filter((s) => s.outletId !== source.outletId);
    await writeRollup(ctx, match, [...others, source], (match.articleCount ?? 0) + 1, now);
    return;
  }
  const base = slugify(title);
  const clash = await ctx.db
    .query("storyIndex")
    .withIndex("by_slug", (q) => q.eq("slug", base))
    .first();
  const slug = clash ? `${base}-${articleId.slice(-6)}` : base;
  const storyId = await ctx.db.insert("storyClusters", {
    canonicalTitle: title,
    slug,
    firstSeenAt: now,
    lastUpdatedAt: now,
  });
  await ctx.db.insert("storyArticles", { storyId, articleId });
  await writeRollup(ctx, { _id: storyId, slug }, [source], 1, now);
}

/**
 * Joins stories that grew separately about one event. Both headlines must fit the other
 * story. The older story survives, and the newer one's link redirects to it.
 */
export async function mergeDuplicates(ctx: MutationCtx, limit: number): Promise<number> {
  const entries = await ctx.db
    .query("storyIndex")
    .withIndex("by_multi", (q) =>
      q.eq("multiSource", true).gte("updatedAt", Date.now() - 2 * DAY_MS),
    )
    .order("desc")
    .take(limit);
  // Index entries are created with their story, so this is story age.
  entries.sort((a, b) => a._creationTime - b._creationTime);
  const headlines = entries.map((e) => e.headlines.split("\n"));

  const gone = new Set<number>();
  for (let i = 0; i < entries.length; i++) {
    if (gone.has(i)) continue;
    let grew = false;
    for (let j = i + 1; j < entries.length; j++) {
      if (gone.has(j)) continue;
      if (!storyMatchScore(entries[i].title, headlines[j])) continue;
      if (!storyMatchScore(entries[j].title, headlines[i])) continue;
      await absorb(ctx, entries[i], entries[j]);
      gone.add(j);
      grew = true;
    }
    if (grew) await refreshStory(ctx, entries[i].storyId);
  }
  return gone.size;
}

async function absorb(ctx: MutationCtx, keep: Doc<"storyIndex">, drop: Doc<"storyIndex">) {
  const links = await ctx.db
    .query("storyArticles")
    .withIndex("by_story", (q) => q.eq("storyId", drop.storyId))
    .take(500);
  for (const link of links) await ctx.db.patch(link._id, { storyId: keep.storyId });
  const redirects = await ctx.db
    .query("storyRedirects")
    .withIndex("by_story", (q) => q.eq("storyId", drop.storyId))
    .take(200);
  for (const row of redirects) await ctx.db.patch(row._id, { storyId: keep.storyId });
  await ctx.db.insert("storyRedirects", { slug: drop.slug, storyId: keep.storyId });
  await ctx.db.delete(drop.storyId);
  await ctx.db.delete(drop._id);
  const kept = await ctx.db.get(keep.storyId);
  if (kept) {
    await ctx.db.patch(kept._id, {
      lastUpdatedAt: Math.max(kept.lastUpdatedAt, drop.updatedAt),
    });
  }
}
