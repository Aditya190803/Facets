/// <reference types="vite/client" />
import { convexTest, type TestConvex } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { DAY_MS } from "./lib/time";
import { refreshStory } from "./lib/storyRollup";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"]);
const setup = () => convexTest(schema, modules);
type T = TestConvex<typeof schema>;

const user = (id: string) => ({
  subject: id,
  issuer: "https://clerk.test",
  email: `${id}@example.com`,
  emailVerified: true,
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** One story covered by the given seeded outlets, last updated `ageDays` ago. */
async function addStory(t: T, slug: string, outlets: string[], ageDays = 0) {
  return t.run(async (ctx) => {
    const at = Date.now() - ageDays * DAY_MS;
    const storyId = await ctx.db.insert("storyClusters", {
      slug,
      canonicalTitle: slug,
      firstSeenAt: at,
      lastUpdatedAt: at,
    });
    for (const externalId of outlets) {
      const outlet = await ctx.db
        .query("outlets")
        .withIndex("by_externalId", (q) => q.eq("externalId", externalId))
        .unique();
      const feed = await ctx.db.query("feeds").first();
      const articleId = await ctx.db.insert("articles", {
        feedId: feed!._id,
        outletId: outlet!._id,
        guid: `${slug}-${externalId}`,
        url: `https://${outlet!.domain}/${slug}`,
        title: `${slug} reported by ${externalId}`,
        publishedAt: at,
        fetchedAt: at,
        contentHash: `${slug}-${externalId}`,
      });
      await ctx.db.insert("storyArticles", { storyId, articleId });
    }
    await refreshStory(ctx, storyId);
    return storyId;
  });
}

describe("accounts", () => {
  it("rejects signed-out callers", async () => {
    const t = setup();
    await expect(t.query(api.follows.mine)).rejects.toThrow(/sign in/);
    await expect(t.mutation(api.topics.follow, { topic: "budget" })).rejects.toThrow(/sign in/);
    await expect(t.mutation(api.account.deleteMyData)).rejects.toThrow(/sign in/);
  });

  it("deletes one reader's data and leaves everyone else's", async () => {
    const t = setup();
    await t.mutation(internal.seed.seedOutlets, {});
    for (const id of ["ann", "bob"]) {
      const as = t.withIdentity(user(id));
      await as.mutation(api.follows.setFollowing, { outletId: "the-hindu", following: true });
      await as.mutation(api.topics.follow, { topic: "budget" });
      await as.mutation(api.newsletter.setSubscription, { enabled: true });
      await t.mutation(internal.verifications.save, {
        userId: id,
        slug: `slug-${id}`,
        contentHash: "h",
        veracity: "true",
        confidence: 80,
        resultJson: "{}",
      });
    }
    const ann = t.withIdentity(user("ann"));
    expect(await ann.mutation(api.account.deleteMyData)).toEqual({ done: true });
    expect(await ann.query(api.topics.list)).toEqual([]);
    expect(await ann.query(api.follows.mine)).toEqual({ outletIds: [] });
    expect(await t.query(api.verifications.getBySlug, { slug: "slug-ann" })).toBeNull();
    const bob = t.withIdentity(user("bob"));
    expect(await bob.query(api.topics.list)).toEqual(["budget"]);
    expect(await bob.query(api.verifications.listMine, {})).toHaveLength(1);
  });

  it("lets only the owner delete a fact-check", async () => {
    const t = setup();
    await t.mutation(internal.verifications.save, {
      userId: "ann",
      slug: "s",
      contentHash: "h",
      veracity: "false",
      confidence: 0.9,
      resultJson: "{}",
    });
    const seen = await t.query(api.verifications.getBySlug, { slug: "s" });
    expect(seen).toMatchObject({ confidence: 90, isMine: false });
    await t.withIdentity(user("bob")).mutation(api.verifications.remove, { id: seen!.id });
    expect(await t.query(api.verifications.getBySlug, { slug: "s" })).not.toBeNull();
    await t.withIdentity(user("ann")).mutation(api.verifications.remove, { id: seen!.id });
    expect(await t.query(api.verifications.getBySlug, { slug: "s" })).toBeNull();
  });
});

describe("AI limits", () => {
  it("caps each reader, hands back failed calls, and caps the whole site", async () => {
    vi.stubEnv("AI_DAILY_LIMIT_PER_USER", "2");
    vi.stubEnv("AI_DAILY_LIMIT_GLOBAL", "3");
    const t = setup();
    const ann = t.withIdentity(user("ann"));
    const bob = t.withIdentity(user("bob"));
    const day = await ann.mutation(internal.usage.reserve, {});
    await ann.mutation(internal.usage.reserve, {});
    await expect(ann.mutation(internal.usage.reserve, {})).rejects.toThrow(/today's 2 AI/);
    await ann.mutation(internal.usage.release, { day });
    expect(await ann.query(api.usage.mine)).toEqual({ used: 1, limit: 2 });
    await ann.mutation(internal.usage.reserve, {});
    await bob.mutation(internal.usage.reserve, {});
    await expect(bob.mutation(internal.usage.reserve, {})).rejects.toThrow(/shared AI budget/);
    // The refused call must not count against the reader.
    expect(await bob.query(api.usage.mine)).toEqual({ used: 1, limit: 2 });
  });
});

describe("stories", () => {
  it("lists only stories with two or more outlets", async () => {
    const t = setup();
    await t.mutation(internal.seed.seedOutlets, {});
    await addStory(t, "solo", ["the-hindu"]);
    await addStory(t, "shared", ["the-hindu", "bbc-news"]);
    await t.mutation(internal.stories.publishFeed, {});
    const cards = await t.query(api.stories.feed, {});
    expect(cards.map((c) => c.slug)).toEqual(["shared"]);
    expect(cards[0].outletCount).toBe(2);
  });

  it("groups new articles, keeps counts right, and publishes the feed", async () => {
    const t = setup();
    await t.mutation(internal.seed.seedOutlets, {});
    const feeds = await t.query(internal.ingestStore.feedByOutlet, {
      externalIds: ["the-hindu", "bbc-news"],
    });
    const add = (outlet: string, guid: string, title: string) =>
      t.mutation(internal.ingestStore.insertArticles, {
        ...feeds[outlet],
        items: [{ guid, url: `https://example.com/${guid}`, title, contentHash: guid }],
      });
    await add("the-hindu", "1", "Kerala floods displace thousands in Wayanad district");
    await add("bbc-news", "2", "Thousands displaced as floods hit Kerala's Wayanad");
    await add("bbc-news", "3", "Wayanad floods: thousands displaced across Kerala");
    expect(await add("bbc-news", "3", "Wayanad floods: thousands displaced across Kerala")).toBe(0);
    await t.mutation(internal.stories.publishFeed, {});
    const [card, ...rest] = await t.query(api.stories.feed, {});
    expect(rest).toEqual([]);
    expect(card).toMatchObject({ outletCount: 2, articleCount: 3 });
    // Rebuilding from the articles must agree with the running totals.
    const before = await t.run((ctx) => ctx.db.get(card.id));
    await t.run((ctx) => refreshStory(ctx, card.id));
    expect(await t.run((ctx) => ctx.db.get(card.id))).toEqual(before);
    expect(await t.query(api.stories.search, { q: "wayanad" })).toHaveLength(1);
  });

  it("prunes old stories with their articles and keeps recent ones", async () => {
    vi.useFakeTimers();
    const t = setup();
    await t.mutation(internal.seed.seedOutlets, {});
    await addStory(t, "old-solo", ["bbc-news"], 8);
    await addStory(t, "week-old", ["the-hindu", "bbc-news"], 8);
    await addStory(t, "ancient", ["the-hindu", "bbc-news"], 61);
    await t.mutation(internal.maintenance.prune, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const left = await t.run(async (ctx) => ({
      stories: (await ctx.db.query("storyClusters").collect()).map((s) => s.slug),
      articles: (await ctx.db.query("articles").collect()).length,
      links: (await ctx.db.query("storyArticles").collect()).length,
      index: (await ctx.db.query("storyIndex").collect()).length,
    }));
    expect(left).toEqual({ stories: ["week-old"], articles: 2, links: 2, index: 1 });
  });
});

describe("deploying", () => {
  it("fills an empty database, and leaves a running one alone", async () => {
    const t = setup();
    const scheduled = () =>
      t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).length);
    vi.useFakeTimers();
    await t.mutation(internal.maintenance.afterDeploy, {});
    expect(await t.query(api.outlets.list, {})).not.toHaveLength(0);
    expect(await scheduled()).toBe(2);
    await t.mutation(internal.stories.publishFeed, {});
    await t.mutation(internal.maintenance.afterDeploy, {});
    expect(await scheduled()).toBe(2);
    vi.clearAllTimers();
  });
});

describe("alerts", () => {
  it("alerts a follower once per story", async () => {
    const t = setup();
    await t.mutation(internal.seed.seedOutlets, {});
    const ann = t.withIdentity(user("ann"));
    await ann.mutation(api.topics.follow, { topic: "  Monsoon " });
    await addStory(t, "monsoon", ["the-hindu", "bbc-news"]);
    expect(await t.mutation(internal.alerts.matchTopics, { since: 0 })).toBe(1);
    expect(await t.mutation(internal.alerts.matchTopics, { since: 0 })).toBe(0);
    const { unread, alerts } = await ann.query(api.alerts.listMine, {});
    expect(unread).toBe(1);
    const id: Id<"topicAlerts"> = alerts[0].id;
    await expect(t.withIdentity(user("bob")).mutation(api.alerts.markRead, { id })).rejects.toThrow(
      /not found/,
    );
  });
});

describe("rating suggestions", () => {
  it("changes the rating only when a maintainer accepts", async () => {
    const t = setup();
    await t.mutation(internal.seed.seedOutlets, {});
    await t.withIdentity(user("ann")).mutation(api.disputes.submit, {
      outletDomain: "https://www.thehindu.com/news",
      proposedBias: "center",
      note: "Their coverage reads as centrist to me.",
    });
    const rating = async () =>
      (await t.query(api.outlets.byDomain, { domain: "thehindu.com" }))?.biasLabel;
    expect(await rating()).toBe("center-left");
    const [open] = await t.query(internal.disputes.listOpen, {});
    await t.mutation(internal.disputes.resolve, { id: open._id, accept: true });
    expect(await rating()).toBe("center");
  });
});

describe("newsletter", () => {
  it("sends one issue a week to subscribers, and unsubscribes only on POST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const t = setup();
    const ann = t.withIdentity(user("ann"));
    await ann.mutation(api.newsletter.setSubscription, { enabled: true });
    const [first] = await t.mutation(internal.newsletter.claimRecipients, { weekKey: "2026-W01" });
    expect(first.email).toBe("ann@example.com");
    expect(await t.mutation(internal.newsletter.claimRecipients, { weekKey: "2026-W01" })).toEqual(
      [],
    );
    const url = `/unsubscribe?token=${first.token}`;
    await t.fetch(url, { method: "GET" });
    expect((await ann.query(api.newsletter.mySubscription))?.enabled).toBe(true);
    await t.fetch(url, { method: "POST" });
    expect((await ann.query(api.newsletter.mySubscription))?.enabled).toBe(false);
  });
});
