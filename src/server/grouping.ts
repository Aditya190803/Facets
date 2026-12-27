import { and, eq, gt, gte, inArray, max, sql } from "drizzle-orm";
import { BIAS_SCORE, normalizeBiasLabel } from "../core/biasScale";
import { computeStoryBlindspot, lowFactualityShare } from "../core/blindspotFormula";
import { expectedCoverage } from "../core/catalogMix";
import { MIN_SHARED, storyMatchScore, titleTokens, tokenWeight } from "../core/cluster";
import type { FeedItem } from "../core/feedParse";
import { pickCanonicalTitle } from "../core/headline";
import { slugify } from "../core/slug";
import { storable } from "../core/text";
import { DAY_MS, startOfDay } from "../core/time";
import { topicsForTitles } from "../core/topics";
import { rawRows, type Db } from "../db/client";
import {
  articles,
  outlets,
  stories,
  storyRedirects,
  topicAlerts,
  type StorySource,
} from "../db/schema";

const MAX_COMPARED_TITLES = 12;
const CANDIDATES_PER_ARTICLE = 16;
const REFRESH_BATCH = 200;

type Outlet = typeof outlets.$inferSelect;
type StoryRow = Omit<typeof stories.$inferSelect, "search">;

/** Stories updated today or yesterday (UTC) can still take new articles. */
const openSince = (now: number) => startOfDay(now) - DAY_MS;

/**
 * Held until the transaction ends. Everything that creates, merges or deletes stories takes
 * it, so overlapping runs cannot split one event into two stories or lose an update.
 */
export async function lockStories(tx: Db) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('facets:stories'))`);
}

const toSource = (outlet: Outlet, title: string): StorySource => ({
  outletId: outlet.id,
  name: outlet.name,
  biasLabel: outlet.biasLabel,
  factuality: outlet.factuality,
  country: outlet.country,
  title,
});

/**
 * Everything derived from a story's sources. Counts are per outlet, so one outlet
 * publishing ten updates does not swing the bias bar.
 */
function rollup(unsorted: StorySource[]) {
  const sources = unsorted.toSorted(
    (a, b) =>
      BIAS_SCORE[normalizeBiasLabel(a.biasLabel)] - BIAS_SCORE[normalizeBiasLabel(b.biasLabel)] ||
      a.name.localeCompare(b.name),
  );
  const biasSpread: Record<string, number> = {};
  for (const s of sources) biasSpread[s.biasLabel] = (biasSpread[s.biasLabel] ?? 0) + 1;
  const countries = sources
    .filter((s) => s.biasLabel !== "unknown")
    .map((s) => s.country ?? undefined);
  const titles = sources.map((s) => s.title);
  const compared = titles.slice(0, MAX_COMPARED_TITLES);
  const blindspot = computeStoryBlindspot(
    biasSpread,
    lowFactualityShare(sources.map((s) => s.factuality)),
    expectedCoverage(countries),
  );
  const side = blindspot.side === "none" ? null : blindspot.side;
  return {
    title: pickCanonicalTitle(titles),
    outletCount: sources.length,
    sources,
    biasSpread,
    topics: topicsForTitles(titles) as string[],
    countries: [...new Set(countries.filter((c) => c !== undefined))].sort(),
    blindspotSide: side,
    blindspotReason: side && blindspot.reason,
    headlines: compared.join("\n"),
    tokens: [...new Set(compared.flatMap((t) => [...titleTokens(t)]))].sort(),
  };
}

/** The columns `rollup` owns, for writing many stories in one upsert. */
const fromExcluded = (column: string) => sql.raw(`excluded.${column}`);
const ROLLUP_UPDATE = {
  title: fromExcluded("title"),
  lastUpdatedAt: fromExcluded("last_updated_at"),
  outletCount: fromExcluded("outlet_count"),
  articleCount: fromExcluded("article_count"),
  sources: fromExcluded("sources"),
  biasSpread: fromExcluded("bias_spread"),
  topics: fromExcluded("topics"),
  countries: fromExcluded("countries"),
  blindspotSide: fromExcluded("blindspot_side"),
  blindspotReason: fromExcluded("blindspot_reason"),
  headlines: fromExcluded("headlines"),
  tokens: fromExcluded("tokens"),
};

async function saveStories(tx: Db, rows: StoryRow[]) {
  if (!rows.length) return;
  await tx
    .insert(stories)
    .values(rows)
    .onConflictDoUpdate({ target: stories.id, set: ROLLUP_UPDATE });
}

const storyColumns = {
  id: stories.id,
  slug: stories.slug,
  title: stories.title,
  firstSeenAt: stories.firstSeenAt,
  lastUpdatedAt: stories.lastUpdatedAt,
  outletCount: stories.outletCount,
  articleCount: stories.articleCount,
  sources: stories.sources,
  biasSpread: stories.biasSpread,
  topics: stories.topics,
  countries: stories.countries,
  blindspotSide: stories.blindspotSide,
  blindspotReason: stories.blindspotReason,
  headlines: stories.headlines,
  tokens: stories.tokens,
  comparison: stories.comparison,
  comparisonOutlets: stories.comparisonOutlets,
  enrichedAt: stories.enrichedAt,
} satisfies Record<keyof StoryRow, unknown>;

/**
 * For each title, the ids of open stories sharing enough distinctive words to match. The
 * weight threshold is the one `storyMatchScore` applies, so no real match is missed.
 */
async function findCandidates(tx: Db, titles: string[], now: number): Promise<number[][]> {
  const found: number[][] = titles.map(() => []);
  const words = titles.flatMap((title, i) =>
    [...titleTokens(title)].map((token) => ({ i, token, weight: tokenWeight(token) })),
  );
  if (!words.length) return found;
  const hits = await rawRows<{ i: number; id: number }>(
    tx,
    sql`
      with words as (
        select * from jsonb_to_recordset(${JSON.stringify(words)}::jsonb)
          as w (i int, token text, weight float8)
      ), ranked as (
        select w.i, s.id,
          row_number() over (
            partition by w.i order by sum(w.weight) desc, s.last_updated_at desc, s.id
          ) as place
        from words w
        join stories s on s.tokens @> array[w.token]
        where s.last_updated_at >= ${new Date(openSince(now)).toISOString()}::timestamptz
        group by w.i, s.id
        having sum(w.weight) >= ${MIN_SHARED - 1e-6}::float8
      )
      select i, id from ranked where place <= ${CANDIDATES_PER_ARTICLE} order by i, place
    `,
  );
  for (const hit of hits) found[hit.i].push(hit.id);
  return found;
}

const sharedWeight = (words: Set<string>, known: Set<string>) => {
  let sum = 0;
  for (const w of words) if (known.has(w)) sum += tokenWeight(w);
  return sum;
};

/** A story as it stands part-way through a batch. New ones have no id until they are saved. */
type Draft = {
  row: Omit<StoryRow, "id"> & { id?: number };
  tokens: Set<string>;
};

export type NewArticle = FeedItem & { outletId: string };

/** Longer values do not fit in a unique index. */
const MAX_URL = 2000;

const cleaned = (items: NewArticle[]): NewArticle[] =>
  items
    .filter((i) => i.url.length <= MAX_URL)
    .map((i) => ({
      ...i,
      guid: storable(i.guid),
      url: storable(i.url),
      title: storable(i.title),
      summary: i.summary && storable(i.summary),
    }));

/** Drops articles already stored, and repeats within the batch. */
async function onlyNew(tx: Db, items: NewArticle[]): Promise<NewArticle[]> {
  const known = await tx
    .select({ url: articles.url, outletId: articles.outletId, guid: articles.guid })
    .from(articles)
    .where(
      sql`${articles.url} in ${items.map((i) => i.url)} or (${articles.outletId}, ${articles.guid}) in ${items.map((i) => sql`(${i.outletId}, ${i.guid})`)}`,
    );
  const guidKey = (a: { outletId: string; guid: string }) => `${a.outletId}\n${a.guid}`;
  const urls = new Set(known.map((k) => k.url));
  const guids = new Set(known.map(guidKey));
  return items.filter((item) => {
    if (urls.has(item.url) || guids.has(guidKey(item))) return false;
    urls.add(item.url);
    guids.add(guidKey(item));
    return true;
  });
}

/** Slugs for new stories, avoiding live ones, old links and each other. */
async function pickSlugs(tx: Db, items: { title: string; suffix: string }[]): Promise<string[]> {
  const bases = items.map((i) => slugify(i.title));
  const options = [...new Set(items.flatMap((i, n) => [bases[n], `${bases[n]}-${i.suffix}`]))];
  if (!options.length) return [];
  const taken = new Set([
    ...(
      await tx.select({ slug: stories.slug }).from(stories).where(inArray(stories.slug, options))
    ).map((r) => r.slug),
    ...(
      await tx
        .select({ slug: storyRedirects.slug })
        .from(storyRedirects)
        .where(inArray(storyRedirects.slug, options))
    ).map((r) => r.slug),
  ]);
  return items.map(({ suffix }, n) => {
    let slug = bases[n];
    if (taken.has(slug)) slug = `${bases[n]}-${suffix}`;
    for (let i = 2; taken.has(slug); i++) slug = `${bases[n]}-${suffix}-${i}`;
    taken.add(slug);
    return slug;
  });
}

/** Short and stable, so a retried batch picks the same slug. */
function shortHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36).padStart(6, "0").slice(-6);
}

/**
 * Stores articles, attaching each to the story it fits or starting a new one. Call inside a
 * transaction. The queries are per batch, not per article, to keep round trips few.
 */
export async function addArticles(tx: Db, incoming: NewArticle[], now: number): Promise<number> {
  const valid = cleaned(incoming);
  if (!valid.length) return 0;
  await lockStories(tx);
  const items = await onlyNew(tx, valid);
  if (!items.length) return 0;

  const outletRows = await tx
    .select()
    .from(outlets)
    .where(inArray(outlets.id, [...new Set(items.map((i) => i.outletId))]));
  const outletById = new Map(outletRows.map((o) => [o.id, o]));

  const candidates = await findCandidates(
    tx,
    items.map((i) => i.title),
    now,
  );
  const ids = [...new Set(candidates.flat())];
  const loaded = ids.length
    ? await tx.select(storyColumns).from(stories).where(inArray(stories.id, ids))
    : [];
  const drafts = new Map<number, Draft>(
    loaded.map((row) => [row.id, { row, tokens: new Set(row.tokens) }]),
  );
  /** Stories this batch created or changed; the database query above cannot know about them. */
  const touched = new Set<Draft>();
  const placed: { item: NewArticle; draft: Draft }[] = [];

  for (const [i, item] of items.entries()) {
    const outlet = outletById.get(item.outletId);
    if (!outlet) continue;
    const words = titleTokens(item.title);
    let best: Draft | null = null;
    let bestScore = 0;
    for (const draft of new Set([...candidates[i].map((id) => drafts.get(id)!), ...touched])) {
      if (sharedWeight(words, draft.tokens) < MIN_SHARED - 1e-6) continue;
      const score = storyMatchScore(item.title, draft.row.headlines.split("\n"));
      if (score > bestScore) [best, bestScore] = [draft, score];
    }
    const source = toSource(outlet, item.title);
    if (best) {
      const others = best.row.sources.filter((s) => s.outletId !== source.outletId);
      Object.assign(best.row, rollup([...others, source]), {
        articleCount: best.row.articleCount + 1,
        lastUpdatedAt: now,
      });
    } else {
      best = {
        row: {
          slug: "",
          firstSeenAt: now,
          lastUpdatedAt: now,
          articleCount: 1,
          comparison: null,
          comparisonOutlets: null,
          enrichedAt: null,
          ...rollup([source]),
        },
        tokens: new Set(),
      };
    }
    best.tokens = new Set(best.row.tokens);
    touched.add(best);
    placed.push({ item, draft: best });
  }

  const fresh = [...touched].filter((d) => d.row.id === undefined);
  const firstUrl = new Map<Draft, NewArticle>();
  for (const { item, draft } of placed) if (!firstUrl.has(draft)) firstUrl.set(draft, item);
  const slugs = await pickSlugs(
    tx,
    fresh.map((d) => {
      const first = firstUrl.get(d)!;
      return { title: first.title, suffix: shortHash(first.url) };
    }),
  );
  fresh.forEach((d, i) => (d.row.slug = slugs[i]));
  if (fresh.length) {
    const saved = await tx
      .insert(stories)
      .values(fresh.map((d) => d.row))
      .returning({ id: stories.id, slug: stories.slug });
    const idBySlug = new Map(saved.map((s) => [s.slug, s.id]));
    for (const d of fresh) d.row.id = idBySlug.get(d.row.slug)!;
  }
  const isNew = new Set(fresh);
  await saveStories(
    tx,
    [...touched].filter((d) => !isNew.has(d)).map((d) => d.row as StoryRow),
  );

  if (placed.length) {
    await tx.insert(articles).values(
      placed.map(({ item, draft }) => ({
        storyId: draft.row.id!,
        outletId: item.outletId,
        guid: item.guid,
        url: item.url,
        title: item.title,
        summary: item.summary,
        publishedAt: item.publishedAt,
        fetchedAt: now,
      })),
    );
  }
  return placed.length;
}

/** Rebuilds stories from their articles: after a merge, or when ratings change. */
export async function refreshStories(tx: Db, ids: number[]) {
  if (!ids.length) return;
  const rows = await tx.select(storyColumns).from(stories).where(inArray(stories.id, ids));
  const links = await tx
    .select({ storyId: articles.storyId, title: articles.title, outlet: outlets })
    .from(articles)
    .innerJoin(outlets, eq(outlets.id, articles.outletId))
    .where(inArray(articles.storyId, ids))
    .orderBy(articles.fetchedAt, articles.id);

  const byStory = new Map<number, { count: number; sources: Map<string, StorySource> }>();
  for (const { storyId, title, outlet } of links) {
    const entry = byStory.get(storyId) ?? { count: 0, sources: new Map() };
    entry.count++;
    entry.sources.set(outlet.id, toSource(outlet, title)); // Oldest first, so the newest wins.
    byStory.set(storyId, entry);
  }
  await saveStories(
    tx,
    rows.flatMap((row) => {
      const entry = byStory.get(row.id);
      if (!entry) return [];
      return [{ ...row, ...rollup([...entry.sources.values()]), articleCount: entry.count }];
    }),
  );
}

/** Recomputes every story, after ratings or grouping rules change. */
export async function rebuildStories(db: Db): Promise<number> {
  let rebuilt = 0;
  for (let after = 0; ;) {
    const ids = await db.transaction(async (tx) => {
      await lockStories(tx);
      const page = await tx
        .select({ id: stories.id })
        .from(stories)
        .where(gt(stories.id, after))
        .orderBy(stories.id)
        .limit(REFRESH_BATCH);
      await refreshStories(
        tx,
        page.map((s) => s.id),
      );
      return page.map((s) => s.id);
    });
    if (!ids.length) return rebuilt;
    rebuilt += ids.length;
    after = ids[ids.length - 1];
  }
}

/**
 * Joins stories that grew separately about one event. Both headlines must fit the other
 * story. The older story survives, and the newer one's link redirects to it. Returns the
 * slugs whose pages changed.
 */
export async function mergeDuplicates(db: Db, now = Date.now(), limit = 250) {
  return db.transaction(async (tx) => {
    await lockStories(tx);
    const recent = await tx
      .select({
        id: stories.id,
        slug: stories.slug,
        title: stories.title,
        headlines: stories.headlines,
      })
      .from(stories)
      .where(and(gt(stories.outletCount, 1), gte(stories.lastUpdatedAt, now - 2 * DAY_MS)))
      .orderBy(sql`${stories.lastUpdatedAt} desc`)
      .limit(limit);
    recent.sort((a, b) => a.id - b.id);
    const headlines = recent.map((e) => e.headlines.split("\n"));

    const gone = new Set<number>();
    const grown: typeof recent = [];
    for (let i = 0; i < recent.length; i++) {
      if (gone.has(i)) continue;
      const drops: number[] = [];
      for (let j = i + 1; j < recent.length; j++) {
        if (gone.has(j)) continue;
        if (!storyMatchScore(recent[i].title, headlines[j])) continue;
        if (!storyMatchScore(recent[j].title, headlines[i])) continue;
        drops.push(j);
        gone.add(j);
      }
      if (!drops.length) continue;
      grown.push(recent[i]);
      await absorb(
        tx,
        recent[i].id,
        drops.map((j) => recent[j]),
      );
    }
    await refreshStories(
      tx,
      grown.map((s) => s.id),
    );
    return {
      merged: gone.size,
      slugs: [...grown, ...[...gone].map((j) => recent[j])].map((s) => s.slug),
    };
  });
}

async function absorb(tx: Db, keepId: number, drops: { id: number; slug: string }[]) {
  const ids = drops.map((d) => d.id);
  await tx.update(articles).set({ storyId: keepId }).where(inArray(articles.storyId, ids));
  await tx
    .update(storyRedirects)
    .set({ storyId: keepId })
    .where(inArray(storyRedirects.storyId, ids));
  await tx.insert(storyRedirects).values(drops.map((d) => ({ slug: d.slug, storyId: keepId })));
  // Readers keep their alerts, but never two for the same story and topic.
  const alerts = await tx.delete(topicAlerts).where(inArray(topicAlerts.storyId, ids)).returning();
  if (alerts.length) {
    await tx
      .insert(topicAlerts)
      .values(alerts.map((a) => ({ ...a, storyId: keepId })))
      .onConflictDoNothing();
  }
  const [{ latest }] = await tx
    .select({ latest: max(stories.lastUpdatedAt) })
    .from(stories)
    .where(inArray(stories.id, [keepId, ...ids]));
  await tx.update(stories).set({ lastUpdatedAt: latest! }).where(eq(stories.id, keepId));
  await tx.delete(stories).where(inArray(stories.id, ids));
}
