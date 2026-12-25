"use node";

import { createHash } from "node:crypto";
import { internalAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { intEnv } from "./lib/env";
import { exaKey, exaSearch } from "./lib/exa";
import { parseFeed, SUMMARY_MAX, type FeedItem } from "./lib/feedParse";
import { cleanHeadline, isLikelyNewsHeadline } from "./lib/headline";
import { outletForHost } from "./lib/outletFromUrl";
import { canonicalArticleUrl, toPlainText, truncate } from "./lib/text";
import { DAY_MS } from "./lib/time";
import { OUTLET_SEED } from "./seedData";

const USER_AGENT = "Facets/1.0 (+https://github.com/Aditya190803/Facets)";
const FETCH_CONCURRENCY = 12;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_FEED_BYTES = 5_000_000;
const INSERT_BATCH = 8;
const MAX_SEEN = 200;

const hash = (s: string, len: number) => createHash("sha256").update(s).digest("hex").slice(0, len);
const seenKey = (item: FeedItem) => hash(item.guid, 10);
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

type DueFeed = {
  id: Id<"feeds">;
  outletId: Id<"outlets">;
  url: string;
  etag?: string;
  lastModified?: string;
  seen: string[];
  failing: boolean;
};
type Fetched =
  | { status: "unchanged" }
  | { status: "ok"; items: FeedItem[]; etag?: string; lastModified?: string };

async function fetchFeed(feed: DueFeed): Promise<Fetched> {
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

async function insertItems(
  ctx: ActionCtx,
  feed: { feedId: Id<"feeds">; outletId: Id<"outlets"> },
  items: FeedItem[],
): Promise<number> {
  let inserted = 0;
  for (let i = 0; i < items.length; i += INSERT_BATCH) {
    inserted += await ctx.runMutation(internal.ingestStore.insertArticles, {
      ...feed,
      items: items
        .slice(i, i + INSERT_BATCH)
        .map((item) => ({ ...item, contentHash: hash(`${item.title}|${item.url}`, 32) })),
    });
  }
  return inserted;
}

/** Fetches feeds in parallel but writes one at a time, so clustering sees every prior article. */
async function pollFeeds(ctx: ActionCtx) {
  const feeds: DueFeed[] = await ctx.runQuery(internal.ingestStore.dueFeeds, { now: Date.now() });
  let inserted = 0;
  let failed = 0;

  for (let i = 0; i < feeds.length; i += FETCH_CONCURRENCY) {
    const group = feeds.slice(i, i + FETCH_CONCURRENCY);
    const results = await Promise.allSettled(group.map(fetchFeed));
    for (const [j, result] of results.entries()) {
      const feed = group[j];
      try {
        if (result.status === "rejected") throw result.reason;
        const fetched = result.value;
        const seen = new Set(feed.seen);
        const fresh =
          fetched.status === "ok" ? fetched.items.filter((item) => !seen.has(seenKey(item))) : [];
        if (fetched.status === "unchanged" || !fresh.length) {
          // Nothing to store, unless a failing feed has just recovered.
          if (feed.failing) {
            await ctx.runMutation(internal.ingestStore.recordPoll, { feedId: feed.id });
          }
          continue;
        }
        inserted += await insertItems(ctx, { feedId: feed.id, outletId: feed.outletId }, fresh);
        await ctx.runMutation(internal.ingestStore.recordPoll, {
          feedId: feed.id,
          etag: fetched.etag,
          lastModified: fetched.lastModified,
          seen: fetched.items.map(seenKey).slice(0, MAX_SEEN),
        });
      } catch (e) {
        failed++;
        await ctx.runMutation(internal.ingestStore.recordPoll, {
          feedId: feed.id,
          error: errorText(e),
        });
      }
    }
  }
  return { feeds: feeds.length, failed, inserted };
}

/**
 * Optional: one Exa search per popular story to find coverage our feeds missed.
 * Paid API, so it runs once per story and is capped by EXA_STORIES_PER_RUN.
 */
async function enrichStories(ctx: ActionCtx) {
  const limit = intEnv("EXA_STORIES_PER_RUN", 2);
  if (!exaKey() || limit === 0) return { stories: 0, inserted: 0 };
  const stories = await ctx.runQuery(internal.ingestStore.storiesToEnrich, { limit });
  let inserted = 0;

  for (const story of stories) {
    try {
      const have = new Set(story.outletIds);
      const hits = await exaSearch(story.title, {
        numResults: 20,
        includeDomains: OUTLET_SEED.filter((o) => !have.has(o.id)).map((o) => o.domain),
        startPublishedDate: new Date(Date.now() - 2 * DAY_MS).toISOString(),
      });
      const byOutlet = new Map<string, FeedItem>();
      for (const hit of hits) {
        const url = canonicalArticleUrl(hit.url);
        const outlet = url && outletForHost(url);
        const title = cleanHeadline(hit.title ?? "");
        if (!url || !outlet || have.has(outlet.id) || byOutlet.has(outlet.id)) continue;
        if (!isLikelyNewsHeadline(title)) continue;
        const published = Date.parse(hit.publishedDate ?? "");
        byOutlet.set(outlet.id, {
          guid: `exa:${hash(url, 24)}`,
          url,
          title: truncate(title, 300),
          summary: hit.text ? truncate(toPlainText(hit.text), SUMMARY_MAX) : undefined,
          publishedAt: Number.isNaN(published) ? undefined : Math.min(published, Date.now()),
        });
      }
      const feeds = await ctx.runQuery(internal.ingestStore.feedByOutlet, {
        externalIds: [...byOutlet.keys()],
      });
      for (const [id, item] of byOutlet) {
        if (feeds[id]) inserted += await insertItems(ctx, feeds[id], [item]);
      }
    } catch (e) {
      console.warn(`enrich failed for ${story.id}: ${errorText(e)}`);
    }
    await ctx.runMutation(internal.ingestStore.markEnriched, { storyId: story.id });
  }
  return { stories: stories.length, inserted };
}

type IngestSummary = {
  rss: { feeds: number; failed: number; inserted: number };
  exa: { stories: number; inserted: number };
  merged: number;
  alerts: number;
};

/** Runs on a cron. By hand: `npx convex run ingest:run` */
export const run = internalAction({
  args: {},
  handler: async (ctx): Promise<IngestSummary> => {
    const startedAt = Date.now();
    const rss = await pollFeeds(ctx);
    const exa = await enrichStories(ctx);
    let merged = 0;
    let alerts = 0;
    if (rss.inserted + exa.inserted > 0) {
      merged = await ctx.runMutation(internal.ingestStore.mergeStories, {});
      alerts = await ctx.runMutation(internal.alerts.matchTopics, { since: startedAt });
      await ctx.runMutation(internal.stories.publishFeed, {});
    }
    const summary = { rss, exa, merged, alerts };
    console.log("ingest", JSON.stringify(summary));
    return summary;
  },
});
