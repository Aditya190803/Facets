"use node";

import Parser from "rss-parser";
import { cleanHeadline, isLikelyNewsHeadline } from "./headline";
import { canonicalArticleUrl, toPlainText, truncate } from "./text";
import { DAY_MS } from "./time";

export type FeedItem = {
  guid: string;
  url: string;
  title: string;
  summary?: string;
  publishedAt?: number;
};

const parser = new Parser();
const MAX_ITEMS = 40;
const MAX_AGE_MS = 3 * DAY_MS;
/** Kept short on purpose: Facets links out to the article instead of replacing it. */
export const SUMMARY_MAX = 150;

/** Feed XML → clean items. Drops non-news, stale items, and links that are not http(s). */
export async function parseFeed(xml: string, now: number): Promise<FeedItem[]> {
  const parsed = await parser.parseString(xml.trim());
  const items: FeedItem[] = [];
  const urls = new Set<string>();
  for (const item of parsed.items ?? []) {
    if (items.length >= MAX_ITEMS) break;
    const url = canonicalArticleUrl(item.link);
    const rawTitle: unknown = item.title;
    if (!url || urls.has(url) || typeof rawTitle !== "string") continue;
    const title = truncate(cleanHeadline(rawTitle), 300);
    if (!isLikelyNewsHeadline(title)) continue;

    const parsedDate = Date.parse(item.isoDate ?? item.pubDate ?? "");
    const publishedAt = Number.isNaN(parsedDate) ? undefined : Math.min(parsedDate, now);
    if (publishedAt !== undefined && now - publishedAt > MAX_AGE_MS) continue;

    const rawSummary: unknown = item.summary ?? item.contentSnippet ?? item.content;
    const summary =
      typeof rawSummary === "string" ? truncate(toPlainText(rawSummary), SUMMARY_MAX) : "";
    urls.add(url);
    items.push({
      guid: (typeof item.guid === "string" && item.guid ? item.guid : url).slice(0, 500),
      url,
      title,
      summary: summary && summary !== title ? summary : undefined,
      publishedAt,
    });
  }
  return items;
}
