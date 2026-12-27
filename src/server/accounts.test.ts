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
import type { Db } from "@/db/client";
import { newsletterSubs, stories, topicAlerts } from "@/db/schema";
import { createTestDb, emptyTables, realPostgres } from "@/test/db";
import { deleteUserData } from "./account";
import { listAlerts, markAlertsRead, matchTopics, unreadAlerts } from "./alerts";
import { syncCatalogue } from "./catalogue";
import { listDisputes, openDisputes, resolveDispute, submitDispute } from "./disputes";
import {
  followedOutlets,
  followedTopics,
  followTopic,
  setFollowing,
  unfollowTopic,
} from "./follows";
import { addArticles, mergeDuplicates, rebuildStories } from "./grouping";
import { withLease } from "./lease";
import {
  claimRecipients,
  ensureDigest,
  renderDigest,
  sendNewsletter,
  subscribe,
  subscription,
  unsubscribe,
  unsubscribeByToken,
} from "./newsletter";
import { findOutletByDomain } from "./outlets";
import { releaseAiCall, reserveAiCall, usageToday } from "./usage";
import {
  listVerifications,
  recentVerification,
  removeVerification,
  saveVerification,
  verificationBySlug,
} from "./verifications";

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

const verified = (id: string) => ({ address: `${id}@example.com`, verified: true });
const factCheckOf = (userId: string) => ({
  userId,
  slug: `slug-${userId}`,
  contentHash: "h",
  claim: "Claim",
  veracity: "true",
  confidence: 80,
  explanation: "Because.",
  sources: [],
});
/** A story on `title`, covered by The Hindu and the BBC. */
const addStory = (title: string) =>
  db.transaction((tx) =>
    addArticles(
      tx,
      ["the-hindu", "bbc-news"].map((outletId) => ({
        outletId,
        guid: `${title}-${outletId}`,
        url: `https://example.com/${encodeURIComponent(title)}/${outletId}`,
        title,
      })),
      Date.now(),
    ),
  );

describe("readers' data", () => {
  it("deletes one reader's data and leaves everyone else's", async () => {
    await addStory("Budget vote splits parliament in Delhi");
    for (const id of ["ann", "bob"]) {
      await setFollowing(db, id, "the-hindu", true);
      await followTopic(db, id, "budget");
      await subscribe(db, id, verified(id));
      await submitDispute(db, id, {
        outletDomain: "thehindu.com",
        note: "Their coverage reads as centrist.",
      });
      await saveVerification(db, factCheckOf(id));
    }
    await matchTopics(db, 0);
    const everything = async (id: string) => ({
      outlets: (await followedOutlets(db, id)).length,
      topics: (await followedTopics(db, id)).length,
      alerts: (await listAlerts(db, id)).length,
      disputes: (await listDisputes(db, id)).length,
      checks: (await listVerifications(db, id)).length,
      email: (await subscription(db, id)).email,
    });
    const full = { outlets: 1, topics: 1, alerts: 1, disputes: 1, checks: 1 };
    expect(await everything("ann")).toEqual({ ...full, email: "ann@example.com" });

    await deleteUserData(db, "ann");
    expect(await everything("ann")).toEqual({
      outlets: 0,
      topics: 0,
      alerts: 0,
      disputes: 0,
      checks: 0,
      email: null,
    });
    expect(await verificationBySlug(db, "slug-ann", null)).toBeNull();
    expect(await everything("bob")).toEqual({ ...full, email: "bob@example.com" });
  });

  it("lets anyone with the link read a fact-check, but only its owner delete it", async () => {
    await saveVerification(db, factCheckOf("ann"));
    const seen = await verificationBySlug(db, "slug-ann", null);
    expect(seen).toMatchObject({ confidence: 80, isMine: false });
    expect(seen).not.toHaveProperty("userId");
    await removeVerification(db, "bob", seen!.id);
    expect(await verificationBySlug(db, "slug-ann", "ann")).toMatchObject({ isMine: true });
    await removeVerification(db, "ann", seen!.id);
    expect(await verificationBySlug(db, "slug-ann", "ann")).toBeNull();
  });

  it("reuses a recent fact-check only for the same reader", async () => {
    await saveVerification(db, factCheckOf("ann"));
    expect(await recentVerification(db, "ann", "h")).toBe("slug-ann");
    expect(await recentVerification(db, "bob", "h")).toBeNull();
    expect(await recentVerification(db, "ann", "other")).toBeNull();
  });
});

describe("follows", () => {
  it("follows and unfollows without repeats", async () => {
    await setFollowing(db, "ann", "bbc-news", true);
    await setFollowing(db, "ann", "bbc-news", true);
    expect(await followedOutlets(db, "ann")).toEqual(["bbc-news"]);
    await setFollowing(db, "bob", "bbc-news", false);
    expect(await followedOutlets(db, "ann")).toEqual(["bbc-news"]);
    await setFollowing(db, "ann", "bbc-news", false);
    expect(await followedOutlets(db, "ann")).toEqual([]);
    await expect(setFollowing(db, "ann", "nope", true)).rejects.toThrow(/not found/);
  });

  it("cleans topics, refuses empty ones and stops at 30", async () => {
    await followTopic(db, "ann", "  Interest   Rates ");
    await followTopic(db, "ann", "interest rates");
    expect(await followedTopics(db, "ann")).toEqual(["interest rates"]);
    await expect(followTopic(db, "ann", " ! ")).rejects.toThrow(/longer/);
    for (let i = 1; i < 30; i++) await followTopic(db, "ann", `topic ${i}`);
    await expect(followTopic(db, "ann", "one more")).rejects.toThrow(/up to 30/);
    expect(await followedTopics(db, "ann")).toHaveLength(30);
    await unfollowTopic(db, "bob", "interest rates");
    expect(await followedTopics(db, "ann")).toHaveLength(30);
  });
});

describe("AI limits", () => {
  it("caps each reader, hands back failed calls, and caps the whole site", async () => {
    vi.stubEnv("AI_DAILY_LIMIT_PER_USER", "2");
    vi.stubEnv("AI_DAILY_LIMIT_GLOBAL", "3");
    const day = await reserveAiCall(db, "ann");
    await reserveAiCall(db, "ann");
    await expect(reserveAiCall(db, "ann")).rejects.toThrow(/today's 2 AI/);
    await releaseAiCall(db, "ann", day);
    expect(await usageToday(db, "ann")).toEqual({ used: 1, limit: 2 });
    await reserveAiCall(db, "ann");
    await reserveAiCall(db, "bob");
    await expect(reserveAiCall(db, "bob")).rejects.toThrow(/shared AI budget/);
    // The refused call must not count against the reader.
    expect(await usageToday(db, "bob")).toEqual({ used: 1, limit: 2 });
  });

  it("allows nothing when a limit is zero", async () => {
    vi.stubEnv("AI_DAILY_LIMIT_PER_USER", "0");
    await expect(reserveAiCall(db, "ann")).rejects.toThrow(/today's 0 AI/);
  });

  it("is not reset by deleting your data", async () => {
    await reserveAiCall(db, "ann");
    await deleteUserData(db, "ann");
    expect((await usageToday(db, "ann")).used).toBe(1);
  });
});

describe("alerts", () => {
  it("alerts a follower once per story, and keeps each reader's alerts their own", async () => {
    await followTopic(db, "ann", "Monsoon");
    await addStory("Monsoon rains reach Kerala early this season");
    expect(await matchTopics(db, 0)).toBe(1);
    expect(await matchTopics(db, 0)).toBe(0);
    const [alert] = await listAlerts(db, "ann");
    expect(alert).toMatchObject({ topic: "monsoon", readAt: null });
    expect(await listAlerts(db, "bob")).toEqual([]);

    await markAlertsRead(db, "bob", alert.id);
    await markAlertsRead(db, "bob");
    expect(await unreadAlerts(db, "ann")).toBe(1);
    await markAlertsRead(db, "ann", alert.id);
    expect(await unreadAlerts(db, "ann")).toBe(0);
  });

  it("keeps one alert when two stories merge", async () => {
    await addStory("Kerala floods displace thousands in Wayanad district");
    // The same event under a second story, as if both had grown separately.
    const [first] = await db.select().from(stories);
    const { id: _, search: _s, ...copy } = first;
    const [second] = await db
      .insert(stories)
      .values({ ...copy, slug: "second" })
      .returning();
    const now = Date.now();
    await db.insert(topicAlerts).values(
      [first.id, second.id].map((storyId) => ({
        userId: "ann",
        topic: "floods",
        storyId,
        createdAt: now,
      })),
    );
    expect((await mergeDuplicates(db)).merged).toBe(1);
    expect(await listAlerts(db, "ann")).toMatchObject([{ storySlug: first.slug }]);
  });
});

describe("rating suggestions", () => {
  const rating = async () => (await findOutletByDomain(db, "thehindu.com"))?.biasLabel;
  const suggest = (userId: string) =>
    submitDispute(db, userId, {
      outletDomain: "https://www.thehindu.com/news",
      proposedBias: "center",
      note: "Their coverage reads as centrist to me.",
    });

  it("changes the rating only when a maintainer accepts, and keeps it after a sync", async () => {
    await addStory("Budget vote splits parliament in Delhi");
    const spread = async () => (await db.select().from(stories))[0].biasSpread;
    expect(await spread()).toEqual({ "center-left": 2 });
    await suggest("ann");
    expect(await rating()).toBe("center-left");
    const [open] = await openDisputes(db);
    expect(await resolveDispute(db, open.id, true)).toBe(true);
    await syncCatalogue(db);
    expect(await rating()).toBe("center");
    await rebuildStories(db);
    expect(await spread()).toEqual({ center: 1, "center-left": 1 });
    await expect(resolveDispute(db, open.id, false)).rejects.toThrow(/No open/);
    expect(await listDisputes(db, "ann")).toMatchObject([{ status: "applied" }]);
    expect(await listDisputes(db, "bob")).toEqual([]);
  });

  it("limits open suggestions per reader", async () => {
    for (let i = 0; i < 20; i++) await suggest("ann");
    await expect(suggest("ann")).rejects.toThrow(/many open/);
    await suggest("bob");
  });
});

describe("newsletter", () => {
  it("needs a verified address", async () => {
    await expect(subscribe(db, "ann", null)).rejects.toThrow(/verified/);
    await expect(subscribe(db, "ann", { ...verified("ann"), verified: false })).rejects.toThrow(
      /verified/,
    );
  });

  it("claims each subscriber once a week, and unsubscribes by token", async () => {
    await subscribe(db, "ann", verified("Ann"));
    await subscribe(db, "bob", verified("bob"));
    await unsubscribe(db, "bob");
    const claimed = await claimRecipients(db, "2026-W01");
    expect(claimed.map((c) => c.email)).toEqual(["ann@example.com"]);
    expect(await claimRecipients(db, "2026-W01")).toEqual([]);
    expect(await claimRecipients(db, "2026-W02")).toHaveLength(1);
    await unsubscribeByToken(db, "not-a-token");
    expect((await subscription(db, "ann")).enabled).toBe(true);
    await unsubscribeByToken(db, claimed[0].token);
    expect((await subscription(db, "ann")).enabled).toBe(false);
  });

  it("sends the same issue once per person, with a working unsubscribe link", async () => {
    vi.stubEnv("RESEND_API_KEY", "key");
    vi.stubEnv("RESEND_FROM", "news@example.com");
    const send = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", send);
    await subscribe(db, "ann", verified("ann"));
    expect(await sendNewsletter(db)).toMatchObject({ status: "no blindspots this week" });

    await addStory("Budget vote splits parliament in Delhi");
    await db.update(stories).set({ blindspotSide: "left", blindspotReason: "Because" });
    expect(await sendNewsletter(db)).toMatchObject({ emailed: 1, failed: 0 });
    expect(await sendNewsletter(db)).toMatchObject({ emailed: 0 });
    expect(send).toHaveBeenCalledTimes(1);
    const mail = JSON.parse(String(send.mock.calls[0][1].body));
    const [{ token }] = await db
      .select({ token: newsletterSubs.unsubscribeToken })
      .from(newsletterSubs);
    expect(mail.to).toEqual(["ann@example.com"]);
    expect(mail.html).toContain(`/unsubscribe?token=${token}`);
  });

  it("escapes headlines in the email", async () => {
    const body = {
      leftBlindspots: [{ slug: "s", title: "<b>Tax & spend</b>", reason: null }],
      rightBlindspots: [],
    };
    expect(renderDigest(body, "https://x.test", "https://x.test/u").html).not.toContain("<b>Tax");
    expect(await ensureDigest(db, "2026-W01")).toBeNull();
  });
});

describe("job leases", () => {
  it("skips a run that overlaps another, and recovers after a crash", async () => {
    const inner = vi.fn();
    const outer = await withLease(db, "ingest", 5, async () => {
      expect(await withLease(db, "ingest", 5, inner)).toBeNull();
      expect(await withLease(db, "prune", 5, async () => "ran")).toBe("ran");
      return "done";
    });
    expect(outer).toBe("done");
    expect(inner).not.toHaveBeenCalled();
    await expect(
      withLease(db, "ingest", 5, () => Promise.reject(new Error("x"))),
    ).rejects.toThrow();
    expect(await withLease(db, "ingest", -1, async () => "again")).toBe("again");
  });

  it("takes over a lease that has expired", async () => {
    const crashed = withLease(db, "ingest", -1, () => new Promise(() => {}));
    void crashed;
    await vi.waitFor(async () =>
      expect(await withLease(db, "ingest", 5, async () => "took over")).toBe("took over"),
    );
  });
});

describe.runIf(realPostgres)("simultaneous requests", () => {
  const settle = async (jobs: Promise<unknown>[]) =>
    (await Promise.allSettled(jobs)).filter((r) => r.status === "fulfilled").length;

  it("never passes the personal or shared AI limit", async () => {
    vi.stubEnv("AI_DAILY_LIMIT_PER_USER", "5");
    vi.stubEnv("AI_DAILY_LIMIT_GLOBAL", "12");
    const times = (n: number, id: string) => Array.from({ length: n }, () => reserveAiCall(db, id));
    expect(await settle(times(40, "ann"))).toBe(5);
    expect(await settle(["b", "c", "d", "e"].flatMap((id) => times(10, id)))).toBe(7);
  });

  it("never emails anyone twice", async () => {
    for (let i = 0; i < 120; i++) await subscribe(db, `u${i}`, verified(`u${i}`));
    const batches = await Promise.all(
      Array.from({ length: 6 }, () => claimRecipients(db, "2026-W01")),
    );
    const emails = batches.flat().map((r) => r.email);
    expect(new Set(emails).size).toBe(emails.length);
  });

  it("keeps the topic and suggestion limits", async () => {
    expect(
      await settle(Array.from({ length: 50 }, (_, i) => followTopic(db, "ann", `topic ${i}`))),
    ).toBe(30);
    const note = "Their coverage reads as centrist to me.";
    expect(
      await settle(
        Array.from({ length: 40 }, () =>
          submitDispute(db, "ann", { outletDomain: "bbc.com", note }),
        ),
      ),
    ).toBe(20);
  });

  it("gives a job to only one of many overlapping runs", async () => {
    const run = vi.fn(() => new Promise((r) => setTimeout(r, 200)));
    await Promise.all(Array.from({ length: 10 }, () => withLease(db, "ingest", 5, run)));
    expect(run).toHaveBeenCalledTimes(1);
  });
});
