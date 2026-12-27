import { describe, expect, it } from "vite-plus/test";
import { parseFeed, SUMMARY_MAX } from "./feedParse";

const now = Date.parse("2026-12-25T12:00:00Z");
const item = (inner: string) => `<item>${inner}</item>`;
const rss = (...items: string[]) =>
  `<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>t</title>${items.join("")}</channel></rss>`;
const title = "<title>Parliament passes new budget bill</title>";

describe("parseFeed", () => {
  it("cleans titles, shortens summaries and strips tracking", async () => {
    const [got] = await parseFeed(
      rss(
        item(
          `<title>LIVE: Parliament &amp;amp; courts clash over budget</title><link>https://a.com/1?utm_source=x</link><guid>g1</guid><pubDate>Fri, 25 Dec 2026 10:00:00 GMT</pubDate><description>${"&lt;b&gt;word&lt;/b&gt; ".repeat(100)}</description>`,
        ),
      ),
      now,
    );
    expect(got).toMatchObject({
      guid: "g1",
      url: "https://a.com/1",
      title: "Parliament & courts clash over budget",
      publishedAt: Date.parse("2026-12-25T10:00:00Z"),
    });
    expect(got.summary!.length).toBeLessThanOrEqual(SUMMARY_MAX);
    expect(got.summary).not.toContain("<");
  });

  it("drops unsafe links, stale items, duplicates and non-news", async () => {
    const link = "<link>https://a.com/1</link>";
    const items = await parseFeed(
      rss(
        item(`${title}<link>javascript:alert(1)</link>`),
        item(
          `${title}<link>https://a.com/old</link><pubDate>Mon, 01 Dec 2025 00:00:00 GMT</pubDate>`,
        ),
        item(`<title>Wordle hints and answer for Friday</title><link>https://a.com/w</link>`),
        item(`${title}${link}`),
        item(`${title}${link}`),
      ),
      now,
    );
    expect(items.map((i) => i.url)).toEqual(["https://a.com/1"]);
  });

  it("reads dc:date, clamps future dates and survives object guids", async () => {
    const [got] = await parseFeed(
      rss(
        item(
          `${title}<link>https://a.com/1</link><guid foo="x"></guid><dc:date>2026-12-26T10:00:00Z</dc:date>`,
        ),
      ),
      now,
    );
    expect(got.publishedAt).toBe(now);
    expect(got.guid).toBe("https://a.com/1");
  });
});
