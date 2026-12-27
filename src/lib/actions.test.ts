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
import { newsletterSubs, stories, topicFollows, usage, verifications } from "@/db/schema";
import { syncCatalogue } from "@/server/catalogue";
import { addArticles } from "@/server/grouping";
import { createTestDb, emptyTables } from "@/test/db";
import { POST as revalidate } from "../../app/api/revalidate/route";
import { GET as unreadCount } from "../../app/api/alerts/unread/route";
import { GET as askUnsubscribe, POST as confirmUnsubscribe } from "../../app/unsubscribe/route";
import * as actions from "./actions";

const state = vi.hoisted(() => ({
  db: null as unknown,
  userId: null as string | null,
  verification: "verified",
  revalidateTag: vi.fn(),
}));
vi.mock("@/db/client", async (original) => ({
  ...(await original<typeof import("@/db/client")>()),
  getDb: () => state.db,
}));
vi.mock("next/cache", () => ({
  refresh: vi.fn(),
  updateTag: vi.fn(),
  revalidateTag: state.revalidateTag,
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: state.userId }),
  currentUser: async () => ({
    primaryEmailAddress: {
      emailAddress: `${state.userId}@example.com`,
      verification: { status: state.verification },
    },
  }),
}));

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
  state.db = db;
});
afterAll(() => close());
beforeEach(async () => {
  await emptyTables(db);
  await syncCatalogue(db);
  state.userId = "ann";
  state.verification = "verified";
  state.revalidateTag.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const chatReply = (content: string) => Response.json({ choices: [{ message: { content } }] });

describe("server actions", () => {
  it("all refuse signed-out callers", async () => {
    state.userId = null;
    const calls: Record<keyof typeof actions, () => Promise<unknown>> = {
      setFollowingAction: () => actions.setFollowingAction("bbc-news", true),
      followTopicAction: () => actions.followTopicAction("budget"),
      unfollowTopicAction: () => actions.unfollowTopicAction("budget"),
      markAlertsReadAction: () => actions.markAlertsReadAction(),
      setSubscriptionAction: () => actions.setSubscriptionAction(true),
      submitDisputeAction: () =>
        actions.submitDisputeAction({ outletDomain: "bbc.com", note: "x".repeat(30) }),
      deleteMyDataAction: () => actions.deleteMyDataAction(),
      factCheckAction: () => actions.factCheckAction("The moon is made of cheese"),
      removeFactCheckAction: () => actions.removeFactCheckAction(1),
      compareFramingAction: () => actions.compareFramingAction("slug"),
    };
    // Fails when an action is added without being listed here.
    expect(Object.keys(calls).sort()).toEqual(Object.keys(actions).sort());
    for (const call of Object.values(calls)) {
      expect(await call()).toEqual({ ok: false, error: "Please sign in to continue." });
    }
  });

  it("refuse malformed arguments, which anyone can send", async () => {
    const bad = { ok: false, error: "That request was not valid." };
    const evil = { toString: () => "x" } as unknown;
    expect(await actions.followTopicAction(evil as string)).toEqual(bad);
    expect(await actions.setFollowingAction(["a"] as unknown as string, true)).toEqual(bad);
    expect(await actions.removeFactCheckAction("1 or 1=1" as unknown as number)).toEqual(bad);
    expect(await actions.markAlertsReadAction(1.5)).toEqual(bad);
    expect(
      await actions.submitDisputeAction(null as unknown as { outletDomain: string; note: string }),
    ).toEqual(bad);
  });

  it("act only for the person in the session", async () => {
    await actions.followTopicAction("budget");
    state.userId = "bob";
    await actions.unfollowTopicAction("budget");
    await actions.deleteMyDataAction();
    expect(await db.select().from(topicFollows)).toMatchObject([{ userId: "ann" }]);
  });

  it("hide internal errors", async () => {
    state.db = { transaction: () => Promise.reject(new Error("password for db at 10.0.0.1")) };
    const result = await actions.followTopicAction("budget");
    state.db = db;
    expect(result).toEqual({ ok: false, error: "Something went wrong. Please try again." });
  });

  it("subscribe only the account's own verified address", async () => {
    state.verification = "unverified";
    expect(await actions.setSubscriptionAction(true)).toMatchObject({ ok: false });
    state.verification = "verified";
    expect(await actions.setSubscriptionAction(true)).toMatchObject({ ok: true });
    expect(await db.select().from(newsletterSubs)).toMatchObject([{ email: "ann@example.com" }]);
  });
});

describe("AI features", () => {
  const used = async () =>
    Object.fromEntries((await db.select().from(usage)).map((u) => [u.key, u.count]));

  it("checks a claim against evidence, and reuses the result", async () => {
    vi.stubEnv("NVIDIA_API_KEY", "k");
    vi.stubEnv("FIRECRAWL_API_KEY", "k");
    const fetched = vi.fn(async (url: string) =>
      url.endsWith("/v2/search")
        ? Response.json({
            success: true,
            data: [{ title: "Moon facts", url: "https://nasa.gov/moon" }],
          })
        : url.endsWith("/v2/scrape")
          ? Response.json({ success: true, data: { markdown: "The Moon is rock." } })
          : chatReply(
              '{"veracity":"false","confidence":95,"explanation":"NASA says rock.","sources":[{"url":"https://nasa.gov/moon"},{"url":"https://made-up.example"}]}',
            ),
    );
    vi.stubGlobal("fetch", fetched);
    const first = await actions.factCheckAction("The moon is made of cheese");
    expect(first).toMatchObject({ ok: true, value: expect.stringMatching(/^[\w-]{16}$/) });
    const calls = fetched.mock.calls.length;
    expect(await actions.factCheckAction("The moon is made of cheese")).toEqual(first);
    expect(fetched).toHaveBeenCalledTimes(calls);
    expect(await used()).toEqual({ "ai:ann": 1, "ai:*": 1 });
    expect(await db.select().from(verifications)).toMatchObject([
      { userId: "ann", veracity: "false", sources: [{ url: "https://nasa.gov/moon" }] },
    ]);
  });

  it("uses Facets' own coverage when web search is down", async () => {
    vi.stubEnv("NVIDIA_API_KEY", "k");
    vi.stubEnv("FIRECRAWL_API_KEY", "k");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void) => {
      queueMicrotask(run);
      return 0;
    }) as unknown as typeof setTimeout);
    const url = "https://bbc.com/deal";
    await db.transaction((tx) =>
      addArticles(
        tx,
        [{ outletId: "bbc-news", guid: "1", url, title: "Senate leaders reach a spending deal" }],
        Date.now(),
      ),
    );
    const search = vi.fn(async (target: string) =>
      target.includes("/v2/")
        ? new Response("blocked", { status: 502 })
        : chatReply(
            JSON.stringify({
              veracity: "true",
              confidence: 90,
              explanation: "x",
              sources: [{ url }],
            }),
          ),
    );
    vi.stubGlobal("fetch", search);
    expect(await actions.factCheckAction("Senate leaders reach spending deal")).toMatchObject({
      ok: true,
    });
    expect(await db.select().from(verifications)).toMatchObject([
      { veracity: "true", sources: [{ url }] },
    ]);
    expect(await actions.factCheckAction("The moon is made of cheese")).toEqual({
      ok: false,
      error: "Web search is busy right now. Please try again in a minute.",
    });
    expect(await used()).toEqual({ "ai:ann": 1, "ai:*": 1 });
  });

  it("gives the request back when the provider fails", async () => {
    vi.stubEnv("NVIDIA_API_KEY", "k");
    vi.stubEnv("FIRECRAWL_API_KEY", "k");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("no", { status: 500 }));
    expect(await actions.factCheckAction("The moon is made of cheese")).toMatchObject({
      ok: false,
    });
    expect(await used()).toEqual({ "ai:ann": 0, "ai:*": 0 });
  });

  it("writes a story's framing summary once for everyone", async () => {
    vi.stubEnv("NVIDIA_API_KEY", "k");
    const fetched = vi.fn(async () => chatReply("They differ."));
    vi.stubGlobal("fetch", fetched);
    await db.transaction((tx) =>
      addArticles(
        tx,
        ["bbc-news", "fox-news"].map((outletId) => ({
          outletId,
          guid: outletId,
          url: `https://example.com/${outletId}`,
          title: "Senate leaders reach a spending deal",
        })),
        Date.now(),
      ),
    );
    const [{ slug }] = await db.select().from(stories);
    expect(await actions.compareFramingAction(slug)).toEqual({ ok: true, value: "They differ." });
    state.userId = "bob";
    expect(await actions.compareFramingAction(slug)).toEqual({ ok: true, value: "They differ." });
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(await used()).toEqual({ "ai:ann": 1, "ai:*": 1 });
  });
});

describe("routes", () => {
  const call = (authorization?: string) =>
    revalidate(
      new Request("https://x.test/api/revalidate", {
        method: "POST",
        headers: authorization ? { authorization } : {},
        body: JSON.stringify({ slugs: ["a", 5, "x".repeat(500)] }),
      }),
    );

  it("refreshes the cache only with the secret", async () => {
    expect((await call("Bearer undefined")).status).toBe(401);
    expect((await call("Bearer ")).status).toBe(401);
    vi.stubEnv("REVALIDATE_SECRET", "s3cret");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(state.revalidateTag).not.toHaveBeenCalled();
    expect((await call("Bearer s3cret")).status).toBe(200);
    expect(state.revalidateTag.mock.calls.map(([tag]) => tag)).toEqual(["feed", "story:a"]);
  });

  it("unsubscribes on POST, never on GET", async () => {
    await actions.setSubscriptionAction(true);
    const enabled = async () => (await db.select().from(newsletterSubs))[0].enabled;
    const [{ unsubscribeToken }] = await db.select().from(newsletterSubs);
    const url = `https://x.test/unsubscribe?token=${unsubscribeToken}`;
    expect(await askUnsubscribe().text()).toContain("<form");
    expect(await enabled()).toBe(true);
    await confirmUnsubscribe(new Request(url, { method: "POST" }));
    expect(await enabled()).toBe(false);
  });

  it("counts no alerts for signed-out readers", async () => {
    state.userId = null;
    expect(await (await unreadCount()).json()).toEqual({ unread: 0 });
  });
});
