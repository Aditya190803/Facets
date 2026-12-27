import { count, eq } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { selectStories } from "@/core/feed";
import { DAY_MS } from "@/core/time";
import type { Db } from "@/db/client";
import { articles, feeds, outlets, stories, storyRedirects } from "@/db/schema";
import { createTestDb, emptyTables, realPostgres } from "@/test/db";
import { syncCatalogue } from "./catalogue";
import { storiesFor } from "./follows";
import { addArticles, mergeDuplicates, rebuildStories } from "./grouping";
import { dueFeeds, ingest } from "./ingest";
import { prune } from "./prune";
import {
  blindspotStories,
  feedStories,
  searchStories,
  sitemapStories,
  storyBySlug,
} from "./stories";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());
beforeEach(async () => {
  await emptyTables(db);
  await syncCatalogue(db);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type Item = [outletId: string, title: string, guid?: string];
/** Stores articles in one batch, as one feed run would. */
const add = (items: Item[], at = Date.now()) =>
  db.transaction((tx) =>
    addArticles(
      tx,
      items.map(([outletId, title, guid = `${outletId}:${title}`]) => ({
        outletId,
        title,
        guid,
        url: `https://example.com/${encodeURIComponent(guid)}`,
      })),
      at,
    ),
  );
const FLOODS: Item[] = [
  ["the-hindu", "Kerala floods displace thousands in Wayanad district"],
  ["bbc-news", "Thousands displaced as floods hit Kerala's Wayanad"],
  ["bbc-news", "Wayanad floods: thousands displaced across Kerala"],
];
const cards = async () => (await feedStories(db)).map((s) => s.card);

describe("grouping", () => {
  it.each([
    ["in one batch", async () => void (await add(FLOODS))],
    [
      "across batches",
      async () => {
        for (const item of FLOODS) await add([item]);
      },
    ],
  ])("groups related articles and keeps counts right %s", async (_, store) => {
    await store();
    expect(await add(FLOODS)).toBe(0);
    const [card, ...rest] = await cards();
    expect(rest).toEqual([]);
    expect(card).toMatchObject({ outletCount: 2, articleCount: 3, topics: ["science"] });
    // Rebuilding from the articles must agree with the running totals.
    const before = await db.select().from(stories);
    expect(await rebuildStories(db)).toBe(1);
    expect(await db.select().from(stories)).toEqual(before);
  });

  it("keeps unrelated stories apart and lists only those with two or more outlets", async () => {
    await add([...FLOODS, ["the-hindu", "Central bank holds interest rates steady in December"]]);
    expect(await cards()).toHaveLength(1);
    expect((await db.select({ n: count() }).from(stories))[0].n).toBe(2);
  });

  it("does not add to a story that ended days ago", async () => {
    await add([FLOODS[0]], Date.now() - 3 * DAY_MS);
    await add([FLOODS[1]]);
    expect(await cards()).toEqual([]);
  });

  it("skips known links from another outlet's feed and repeats inside a batch", async () => {
    await add([["the-hindu", FLOODS[0][1], "same"]]);
    expect(
      await add([
        ["bbc-news", FLOODS[1][1], "same"],
        ["bbc-news", "A different headline about something else", "x"],
        ["bbc-news", "A different headline about something else", "x"],
      ]),
    ).toBe(1);
  });

  it("gives stories with the same headline different links", async () => {
    const title = "Storm warning issued for the eastern coast";
    await add([["the-hindu", title, "a"]], Date.now() - 4 * DAY_MS);
    await add([["bbc-news", title, "b"]]);
    const slugs = (await db.select({ slug: stories.slug }).from(stories)).map((s) => s.slug);
    expect(new Set(slugs).size).toBe(2);
  });

  it("stores text Postgres would otherwise refuse", async () => {
    const half = "Volcano erupts near the \0 island capital \ud83d";
    expect(await add([["the-hindu", half, "g"]])).toBe(1);
  });

  it("merges stories about one event, and the old link still works", async () => {
    await add(FLOODS);
    const [first] = await db.select().from(stories);
    const { id: _, search: _s, ...copy } = first;
    const later = first.lastUpdatedAt + 1000;
    const [twin] = await db
      .insert(stories)
      .values({ ...copy, slug: "twin", lastUpdatedAt: later })
      .returning();
    await db.insert(articles).values({
      storyId: twin.id,
      outletId: "fox-news",
      guid: "g",
      url: "https://example.com/g",
      title: "Kerala floods displace thousands in Wayanad",
      fetchedAt: later,
    });
    await db.insert(storyRedirects).values({ slug: "older-link", storyId: twin.id });

    expect(await mergeDuplicates(db)).toEqual({ merged: 1, slugs: [first.slug, "twin"] });
    expect(await mergeDuplicates(db)).toEqual({ merged: 0, slugs: [] });
    for (const slug of ["twin", "older-link", first.slug]) {
      expect(await storyBySlug(db, slug)).toMatchObject({
        slug: first.slug,
        outletCount: 3,
        articleCount: 4,
        lastUpdatedAt: later,
      });
    }
  });
});

describe("reading", () => {
  it("shows a story with its coverage, newest first, and related stories", async () => {
    await add(FLOODS);
    await add([
      ["the-hindu", "Wayanad landslide relief camps close after a month"],
      ["bbc-news", "Relief camps for Wayanad landslide victims close"],
    ]);
    const [flood] = (await cards()).filter((c) => /flood/i.test(c.title));
    const story = await storyBySlug(db, flood.slug);
    expect(story?.articles).toHaveLength(3);
    expect(story?.articles[0]).toMatchObject({
      outlet: { id: "bbc-news", name: expect.any(String) },
    });
    expect(typeof story?.articles[0].publishedAt).toBe("number");
    expect(story?.related).toHaveLength(1);
    expect(await storyBySlug(db, "missing")).toBeNull();
  });

  it("searches listed stories, putting full matches first", async () => {
    await add(FLOODS);
    await add([
      ["the-hindu", "Kerala wins the national football final"],
      ["bbc-news", "National football final won by Kerala"],
      ["the-hindu", "Wayanad tiger census finds higher numbers"],
    ]);
    expect(await searchStories(db, "wayanad")).toHaveLength(1);
    expect((await searchStories(db, "kerala flood")).map((s) => s.outletCount)).toHaveLength(2);
    expect((await searchStories(db, "kerala flood"))[0].title).toMatch(/flood/i);
    for (const odd of ["a", "the", "'); drop table stories; --", "& | ! :*", "\0\0\0"]) {
      expect(Array.isArray(await searchStories(db, odd))).toBe(true);
    }
  });

  it("filters blindspots by side, and lists only wider stories in the sitemap", async () => {
    await add(FLOODS);
    expect(await blindspotStories(db, undefined, 10)).toEqual([]);
    await db.update(stories).set({ blindspotSide: "left" });
    expect(await blindspotStories(db, "left", 10)).toHaveLength(1);
    expect(await blindspotStories(db, "right", 10)).toEqual([]);
    expect(await sitemapStories(db)).toEqual([]);
  });

  it("builds a personal feed from outlets and topics", async () => {
    await add(FLOODS);
    const feed = await feedStories(db);
    expect(storiesFor(feed, ["bbc-news"], [], 30)).toHaveLength(1);
    expect(storiesFor(feed, [], ["wayanad"], 30)).toHaveLength(1);
    expect(storiesFor(feed, ["cnn"], ["cricket"], 30)).toEqual([]);
    expect(
      selectStories(
        feed.map((s) => s.card),
        { country: "US" },
        5,
      ),
    ).toEqual([]);
  });
});

describe("pruning", () => {
  it("deletes old stories with their articles and keeps recent ones, however often it runs", async () => {
    const ago = (days: number) => Date.now() - days * DAY_MS;
    await add([["bbc-news", "Lone report about a village fair"]], ago(8));
    await add(FLOODS, ago(8.5));
    await add(
      [
        ["the-hindu", "Parliament passes the long delayed water bill"],
        ["bbc-news", "Long delayed water bill passes parliament"],
      ],
      ago(61),
    );
    expect(await prune(db)).toEqual({ stories: 2 });
    expect(await prune(db)).toEqual({ stories: 0 });
    expect((await cards()).map((c) => c.articleCount)).toEqual([3]);
    expect((await db.select({ n: count() }).from(articles))[0].n).toBe(3);
  });
});

describe("feed runs", () => {
  const rss = (titles: string[], id: string) =>
    `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${titles
      .map(
        (t, i) =>
          `<item><title>${t}</title><link>https://${id}.example/${i}</link><guid>${id}-${i}</guid></item>`,
      )
      .join("")}</channel></rss>`;

  async function onlyFeeds(...ids: string[]) {
    await db.update(feeds).set({ enabled: false });
    for (const id of ids) {
      await db
        .update(feeds)
        .set({ enabled: true, url: `https://${id}.example/rss` })
        .where(eq(feeds.outletId, id));
    }
  }
  const feed = async (id: string) =>
    (await db.select().from(feeds).where(eq(feeds.outletId, id)))[0];

  it("stores news once, records failures, and recovers", async () => {
    await onlyFeeds("the-hindu", "bbc-news", "fox-news");
    let foxWorks = false;
    vi.stubGlobal("fetch", async (url: string) => {
      const id = new URL(url).hostname.split(".")[0];
      if (id === "fox-news" && !foxWorks) return new Response("no", { status: 503 });
      const titles = FLOODS.filter(([o]) => o === id).map(([, t]) => t);
      return new Response(
        rss(titles.length ? titles : ["Senate leaders reach a spending deal"], id),
        {
          headers: { etag: `"${id}"` },
        },
      );
    });

    const first = await ingest(db);
    expect(first.rss).toEqual({ feeds: 3, failed: 1, inserted: 3 });
    expect(first.changed).toEqual((await cards()).map((c) => c.slug));
    expect(await feed("bbc-news")).toMatchObject({ etag: '"bbc-news"', failCount: 0 });
    expect(await feed("fox-news")).toMatchObject({ failCount: 1, lastError: "HTTP 503" });

    foxWorks = true;
    const second = await ingest(db);
    expect(second.rss).toEqual({ feeds: 3, failed: 0, inserted: 1 });
    expect(second.changed).toEqual([]);
    expect(await feed("fox-news")).toMatchObject({ failCount: 0, lastError: null });
  });

  it("waits longer between tries of a feed that keeps failing", async () => {
    await onlyFeeds("bbc-news");
    const now = Date.now();
    await db.update(feeds).set({ failCount: 5, lastFetchedAt: now - DAY_MS / 12 });
    expect(await dueFeeds(db, now)).toEqual([]);
    expect(await dueFeeds(db, now + DAY_MS / 12)).toHaveLength(1);
  });

  it("resets a feed whose address changed, and turns off outlets that left the catalogue", async () => {
    await onlyFeeds("bbc-news");
    await db.update(feeds).set({ failCount: 9, etag: "x" });
    await db.insert(outlets).values({
      id: "gone",
      name: "Gone",
      domain: "gone.example",
      biasLabel: "center",
      factuality: "high",
      ratingSource: "manual-seed",
    });
    await db.insert(feeds).values({ outletId: "gone", url: "https://gone.example", enabled: true });
    await syncCatalogue(db);
    expect(await feed("bbc-news")).toMatchObject({ failCount: 0, etag: null, enabled: true });
    expect(await feed("fox-news")).toMatchObject({ failCount: 9, etag: "x" });
    expect(await feed("gone")).toMatchObject({ enabled: false });
  });

  it.runIf(realPostgres)("builds the same stories when runs overlap", async () => {
    await onlyFeeds("the-hindu", "bbc-news");
    vi.stubGlobal("fetch", async (url: string) => {
      const id = new URL(url).hostname.split(".")[0];
      return new Response(
        rss(
          FLOODS.filter(([o]) => o === id).map(([, t]) => t),
          id,
        ),
      );
    });
    await Promise.all(Array.from({ length: 5 }, () => ingest(db)));
    expect(await cards()).toMatchObject([{ outletCount: 2, articleCount: 3 }]);
    expect((await db.select({ n: count() }).from(stories))[0].n).toBe(1);
  });
});
