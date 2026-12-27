import { and, desc, eq, gt, gte, isNotNull, sql } from "drizzle-orm";
import { tokenWeight, titleTokens } from "../core/cluster";
import type { FeedStory, StoryCard } from "../core/feed";
import { rawRows, type Db } from "../db/client";
import { articles, outlets, stories, storyRedirects } from "../db/schema";

/** Stories in the feed: about two days of news. */
const FEED_SIZE = 200;
const NAMES_SHOWN = 4;
const MAX_ARTICLES = 120;
const RELATED = 4;
const listed = gt(stories.outletCount, 1);

const cardColumns = {
  id: stories.id,
  slug: stories.slug,
  title: stories.title,
  firstSeenAt: stories.firstSeenAt,
  lastUpdatedAt: stories.lastUpdatedAt,
  outletCount: stories.outletCount,
  articleCount: stories.articleCount,
  biasSpread: stories.biasSpread,
  topics: stories.topics,
  countries: stories.countries,
  blindspotSide: stories.blindspotSide,
  blindspotReason: stories.blindspotReason,
  sources: stories.sources,
};
type CardRow = Pick<typeof stories.$inferSelect, keyof typeof cardColumns>;

const toCard = ({ sources, ...rest }: CardRow): StoryCard => ({
  ...rest,
  sourceNames: sources.slice(0, NAMES_SHOWN).map((s) => s.name),
});

/** The whole feed, newest first. The web app caches it and filters with `selectStories`. */
export async function feedStories(db: Db): Promise<FeedStory[]> {
  const rows = await db
    .select(cardColumns)
    .from(stories)
    .where(listed)
    .orderBy(desc(stories.lastUpdatedAt), desc(stories.id))
    .limit(FEED_SIZE);
  return rows.map((s) => ({ card: toCard(s), outletIds: s.sources.map((x) => x.outletId) }));
}

export async function blindspotStories(
  db: Db,
  side: "left" | "right" | undefined,
  limit: number,
): Promise<StoryCard[]> {
  const rows = await db
    .select(cardColumns)
    .from(stories)
    .where(side ? eq(stories.blindspotSide, side) : isNotNull(stories.blindspotSide))
    .orderBy(desc(stories.lastUpdatedAt), desc(stories.id))
    .limit(limit);
  return rows.map(toCard);
}

/** Stories mentioning any of the words. Those with all of them come first. */
export async function searchStories(db: Db, input: string, limit = 30): Promise<StoryCard[]> {
  const q = input.replaceAll("\0", "").trim().slice(0, 200);
  if (q.length < 2) return [];
  const all = sql`plainto_tsquery('english', ${q})`;
  const any = sql`replace(${all}::text, ' & ', ' | ')::tsquery`;
  const rows = await db
    .select(cardColumns)
    .from(stories)
    .where(and(listed, sql`${stories.search} @@ ${any}`))
    .orderBy(
      sql`${stories.search} @@ ${all} desc`,
      sql`ts_rank(${stories.search}, ${any}, 1) desc`,
      desc(stories.lastUpdatedAt),
    )
    .limit(limit);
  return rows.map(toCard);
}

/** Listed stories sharing the most distinctive words with this headline. */
async function relatedStories(db: Db, storyId: number, title: string) {
  const words = [...titleTokens(title)].map((token) => ({ token, weight: tokenWeight(token) }));
  if (!words.length) return [];
  return rawRows<{ slug: string; title: string }>(
    db,
    sql`
      select s.slug, s.title
      from jsonb_to_recordset(${JSON.stringify(words)}::jsonb) as w (token text, weight float8)
      join stories s on s.tokens @> array[w.token]
      where s.outlet_count > 1 and s.id <> ${storyId}
      group by s.id
      having sum(w.weight) >= 1
      order by sum(w.weight) desc, s.last_updated_at desc
      limit ${RELATED}
    `,
  );
}

/** Articles from the stories that share most of a claim's distinctive words. */
export async function coverageOf(db: Db, claim: string) {
  const words = [...titleTokens(claim)].map((token) => ({ token, weight: tokenWeight(token) }));
  if (!words.length) return [];
  const enough = Math.max(1, words.reduce((sum, w) => sum + w.weight, 0) / 2);
  return rawRows<{ url: string; title: string; text: string }>(
    db,
    sql`
      with matched as (
        select s.id, sum(w.weight) as score
        from jsonb_to_recordset(${JSON.stringify(words)}::jsonb) as w (token text, weight float8)
        join stories s on s.tokens @> array[w.token]
        group by s.id
        having sum(w.weight) >= ${enough}
        order by score desc
        limit 3
      )
      select a.url, o.name || ': ' || a.title as title, coalesce(a.summary, '') as text
      from matched m
      join articles a on a.story_id = m.id
      join outlets o on o.id = a.outlet_id
      order by m.score desc, a.published_at desc nulls last, a.id desc
      limit 6
    `,
  );
}

async function findStory(db: Db, slug: string) {
  const columns = { ...cardColumns, comparison: stories.comparison };
  const [story] = await db.select(columns).from(stories).where(eq(stories.slug, slug));
  if (story) return story;
  const [moved] = await db
    .select(columns)
    .from(storyRedirects)
    .innerJoin(stories, eq(stories.id, storyRedirects.storyId))
    .where(eq(storyRedirects.slug, slug));
  return moved ?? null;
}

/** A story with its coverage. The slug differs from the one asked for when stories merged. */
export async function storyBySlug(db: Db, slug: string) {
  const story = await findStory(db, slug);
  if (!story) return null;
  const published = sql<number>`coalesce(${articles.publishedAt}, ${articles.fetchedAt})`.mapWith(
    articles.fetchedAt,
  );
  const coverage = await db
    .select({
      id: articles.id,
      title: articles.title,
      summary: articles.summary,
      url: articles.url,
      publishedAt: published,
      outlet: {
        id: outlets.id,
        name: outlets.name,
        domain: outlets.domain,
        biasLabel: outlets.biasLabel,
        factuality: outlets.factuality,
        ownership: outlets.ownership,
        country: outlets.country,
      },
    })
    .from(articles)
    .innerJoin(outlets, eq(outlets.id, articles.outletId))
    .where(eq(articles.storyId, story.id))
    .orderBy(sql`${published} desc`, desc(articles.id))
    .limit(MAX_ARTICLES);
  const { comparison, ...card } = story;
  return {
    ...toCard(card),
    articles: coverage,
    biasComparison: comparison,
    related: await relatedStories(db, story.id, story.title),
  };
}

export async function sitemapStories(db: Db) {
  return db
    .select({ slug: stories.slug, lastUpdatedAt: stories.lastUpdatedAt })
    .from(stories)
    .where(gte(stories.outletCount, 3))
    .orderBy(desc(stories.lastUpdatedAt))
    .limit(1000);
}

/** Slugs of listed stories changed since a time, whose cached pages are out of date. */
export async function changedSlugs(db: Db, since: number): Promise<string[]> {
  const rows = await db
    .select({ slug: stories.slug })
    .from(stories)
    .where(and(listed, gte(stories.lastUpdatedAt, since)));
  return rows.map((r) => r.slug);
}
