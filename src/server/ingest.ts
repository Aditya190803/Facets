import { createHash } from "node:crypto";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { intEnv } from "../core/env";
import { parseFeed, SUMMARY_MAX, type FeedItem } from "../core/feedParse";
import { cleanHeadline, isLikelyNewsHeadline } from "../core/headline";
import { OUTLET_SEED } from "../core/outletCatalogue";
import { outletForHost } from "../core/outletFromUrl";
import { canonicalArticleUrl, storable, toPlainText, truncate } from "../core/text";
import { DAY_MS, HOUR_MS } from "../core/time";
import type { Db } from "../db/client";
import { feeds, stories } from "../db/schema";
import { matchTopics } from "./alerts";
import { exaKey, exaSearch } from "./exa";
import { addArticles, mergeDuplicates, type NewArticle } from "./grouping";
import { changedSlugs } from "./stories";

const USER_AGENT = "Facets/1.0 (+https://github.com/Aditya190803/Facets)";
const FETCH_CONCURRENCY = 12;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_FEED_BYTES = 5_000_000;
const MAX_SEEN = 200;
const MAX_BACKOFF_HOURS = 24;
const POLL_SLACK_MS = 5 * 60_000;
/** Alerts look back further than one run, so a run that crashed is made up for. */
const ALERT_WINDOW_MS = 3 * HOUR_MS;

const hash = (s: string, len: number) => createHash("sha256").update(s).digest("hex").slice(0, len);
const seenKey = (item: FeedItem) => hash(item.guid, 10);
/** Database errors wrap the useful message in one that repeats the whole query. */
const errorText = (e: unknown) => {
  const root = e instanceof Error && e.cause instanceof Error ? e.cause : e;
  return root instanceof Error ? root.message : String(root);
};

type Feed = typeof feeds.$inferSelect;
type Fetched =
  | { status: "unchanged" }
  | { status: "ok"; items: FeedItem[]; etag?: string; lastModified?: string };

async function fetchFeed(feed: Feed): Promise<Fetched> {
  const headers: Record<string, string> = {
    "User-Agent": USER_AGENT,
    Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5",
  };
  if (feed.etag) headers["If-None-Match"] = feed.etag;
  if (feed.lastModified) headers["If-Modified-Since"] = feed.lastModified;

  const res = await fetch(feed.url, { headers, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (res.status === 304) return { status: "unchanged" };
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength > MAX_FEED_BYTES) throw new Error("feed too large");
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 200));
  const charset =
    /charset=["']?([\w-]+)/i.exec(res.headers.get("content-type") ?? "")?.[1] ??
    /encoding=["']([\w-]+)["']/i.exec(head)?.[1] ??
    "utf-8";
  return {
    status: "ok",
    items: await parseFeed(new TextDecoder(charset).decode(bytes), Date.now()),
    etag: res.headers.get("etag") ?? undefined,
    lastModified: res.headers.get("last-modified") ?? undefined,
  };
}

/** Enabled feeds, minus those backing off after repeated failures. */
export async function dueFeeds(db: Db, now: number): Promise<Feed[]> {
  const rows = await db.select().from(feeds).where(eq(feeds.enabled, true));
  return rows.filter((f) => {
    if (f.failCount < 3) return true;
    const waitHours = Math.min(2 ** (f.failCount - 3), MAX_BACKOFF_HOURS);
    return now - (f.lastFetchedAt ?? 0) >= waitHours * HOUR_MS - POLL_SLACK_MS;
  });
}

type Poll = { feed: Feed; items: NewArticle[]; update: Partial<Feed> | null };

/** Works out what a fetched feed adds. No update means there is nothing to write. */
function readPoll(feed: Feed, fetched: Fetched): Poll {
  const healthy = { lastFetchedAt: Date.now(), lastError: null, failCount: 0 };
  const seen = new Set(feed.seen);
  const fresh =
    fetched.status === "ok" ? fetched.items.filter((item) => !seen.has(seenKey(item))) : [];
  if (fetched.status === "unchanged" || !fresh.length) {
    return { feed, items: [], update: feed.failCount > 0 ? healthy : null };
  }
  return {
    feed,
    items: fresh.map((item) => ({ ...item, outletId: feed.outletId })),
    update: {
      ...healthy,
      seen: fetched.items.map(seenKey).slice(0, MAX_SEEN),
      etag: fetched.etag ?? null,
      lastModified: fetched.lastModified ?? null,
    },
  };
}

/** Saves articles and feed state together, so a crash never marks unsaved items as seen. */
async function storePolls(db: Db, polls: Poll[]): Promise<number> {
  return db.transaction(async (tx) => {
    const inserted = await addArticles(
      tx,
      polls.flatMap((p) => p.items),
      Date.now(),
    );
    for (const { feed, update } of polls) {
      if (update) await tx.update(feeds).set(update).where(eq(feeds.outletId, feed.outletId));
    }
    return inserted;
  });
}

async function pollFeeds(db: Db) {
  const due = await dueFeeds(db, Date.now());
  let inserted = 0;
  let failed = 0;
  const fail = async (feed: Feed, e: unknown) => {
    failed++;
    await db
      .update(feeds)
      .set({
        lastFetchedAt: Date.now(),
        lastError: storable(errorText(e)).slice(0, 300),
        failCount: feed.failCount + 1,
      })
      .where(eq(feeds.outletId, feed.outletId));
  };

  for (let i = 0; i < due.length; i += FETCH_CONCURRENCY) {
    const group = due.slice(i, i + FETCH_CONCURRENCY);
    const results = await Promise.allSettled(group.map(fetchFeed));
    const polls: Poll[] = [];
    for (const [j, result] of results.entries()) {
      if (result.status === "rejected") await fail(group[j], result.reason);
      else polls.push(readPoll(group[j], result.value));
    }
    if (!polls.some((p) => p.update)) continue;
    try {
      inserted += await storePolls(db, polls);
    } catch (e) {
      // Retry one by one, so a single bad feed does not hold back the others.
      console.warn(`batch failed, retrying each feed: ${errorText(e)}`);
      for (const poll of polls) {
        try {
          inserted += await storePolls(db, [poll]);
        } catch (error) {
          await fail(poll.feed, error);
        }
      }
    }
  }
  return { feeds: due.length, failed, inserted };
}

/** Popular recent stories that have not been widened by search yet. */
async function storiesToEnrich(db: Db, limit: number) {
  return db
    .select({ id: stories.id, title: stories.title, sources: stories.sources })
    .from(stories)
    .where(
      and(
        isNull(stories.enrichedAt),
        gte(stories.outletCount, 3),
        gte(stories.lastUpdatedAt, Date.now() - 2 * HOUR_MS),
      ),
    )
    .orderBy(desc(stories.outletCount))
    .limit(limit);
}

/**
 * Optional: one Exa search per popular story to find coverage our feeds missed.
 * Paid API, so it runs once per story and is capped by EXA_STORIES_PER_RUN.
 */
async function enrichStories(db: Db) {
  const limit = intEnv("EXA_STORIES_PER_RUN", 2);
  if (!exaKey() || limit === 0) return { stories: 0, inserted: 0 };
  const picked = await storiesToEnrich(db, limit);
  let inserted = 0;

  for (const story of picked) {
    // Marked first: a crash must not pay for the same search again.
    await db.update(stories).set({ enrichedAt: Date.now() }).where(eq(stories.id, story.id));
    try {
      const have = new Set(story.sources.map((s) => s.outletId));
      const hits = await exaSearch(story.title, {
        numResults: 20,
        includeDomains: OUTLET_SEED.filter((o) => !have.has(o.id)).map((o) => o.domain),
        startPublishedDate: new Date(Date.now() - 2 * DAY_MS).toISOString(),
      });
      const byOutlet = new Map<string, NewArticle>();
      for (const hit of hits) {
        const url = canonicalArticleUrl(hit.url);
        const outlet = url && outletForHost(url);
        const title = cleanHeadline(hit.title ?? "");
        if (!url || !outlet || have.has(outlet.id) || byOutlet.has(outlet.id)) continue;
        if (!isLikelyNewsHeadline(title)) continue;
        const published = Date.parse(hit.publishedDate ?? "");
        byOutlet.set(outlet.id, {
          outletId: outlet.id,
          guid: `exa:${hash(url, 24)}`,
          url,
          title: truncate(title, 300),
          summary: hit.text ? truncate(toPlainText(hit.text), SUMMARY_MAX) : undefined,
          publishedAt: Number.isNaN(published) ? undefined : Math.min(published, Date.now()),
        });
      }
      inserted += await db.transaction((tx) => addArticles(tx, [...byOutlet.values()], Date.now()));
    } catch (e) {
      console.warn(`enrich failed for story ${story.id}: ${errorText(e)}`);
    }
  }
  return { stories: picked.length, inserted };
}

/** Fetches every due feed and updates the stories. Safe to repeat: nothing is stored twice. */
export async function ingest(db: Db) {
  const startedAt = Date.now();
  const rss = await pollFeeds(db);
  const exa = await enrichStories(db);
  const { merged, slugs } = await mergeDuplicates(db);
  const alerts = await matchTopics(db, startedAt - ALERT_WINDOW_MS);
  const changed = [...new Set([...slugs, ...(await changedSlugs(db, startedAt))])];
  return { rss, exa, merged, alerts, changed };
}
