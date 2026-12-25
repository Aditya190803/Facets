import { v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";

function weekKey(d = new Date()): string {
  const y = d.getUTCFullYear();
  // ISO-ish week number
  const onejan = new Date(Date.UTC(y, 0, 1));
  const week = Math.ceil(
    ((d.getTime() - onejan.getTime()) / 86_400_000 + onejan.getUTCDay() + 1) / 7,
  );
  return `${y}-W${String(week).padStart(2, "0")}`;
}

export const getMySub = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return { enabled: false, email: null };
    const row = await ctx.db
      .query("newsletterSubs")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .first();
    return {
      enabled: row?.enabled ?? false,
      email: row?.email ?? identity.email ?? null,
    };
  },
});

export const setSub = mutation({
  args: {
    enabled: v.boolean(),
    email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");
    const email = (args.email ?? identity.email ?? "").trim().toLowerCase() || undefined;
    if (args.enabled && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      throw new Error("valid email required to subscribe");
    }
    const existing = await ctx.db
      .query("newsletterSubs")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { enabled: args.enabled, email, updatedAt: now });
    } else {
      await ctx.db.insert("newsletterSubs", {
        userId: identity.subject,
        email,
        enabled: args.enabled,
        updatedAt: now,
      });
    }
    return { ok: true };
  },
});

export const latestDigest = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("newsletterDigests").order("desc").take(1);
    const d = rows[0];
    if (!d) return { digest: null };
    return {
      digest: {
        weekKey: d.weekKey,
        body: JSON.parse(d.bodyJson) as unknown,
        createdAt: d.createdAt,
        sentAt: d.sentAt ?? null,
        sendStatus: d.sendStatus ?? null,
      },
    };
  },
});

export const buildDigest = internalMutation({
  args: {},
  handler: async (ctx) => {
    const key = weekKey();
    const existing = await ctx.db
      .query("newsletterDigests")
      .withIndex("by_weekKey", (q) => q.eq("weekKey", key))
      .first();
    if (existing) return { weekKey: key, id: existing._id, created: false };

    const left = await ctx.db
      .query("storyClusters")
      .withIndex("by_blindspot", (q) => q.eq("blindspotSide", "left"))
      .order("desc")
      .take(8);
    const right = await ctx.db
      .query("storyClusters")
      .withIndex("by_blindspot", (q) => q.eq("blindspotSide", "right"))
      .order("desc")
      .take(8);

    const mapStory = (s: (typeof left)[0]) => ({
      slug: s.slug,
      title: s.canonicalTitle,
      reason: s.blindspotReason ?? null,
    });

    const body = {
      weekKey: key,
      leftBlindspots: left.map(mapStory),
      rightBlindspots: right.map(mapStory),
      generatedAt: new Date().toISOString(),
    };

    const id = await ctx.db.insert("newsletterDigests", {
      weekKey: key,
      bodyJson: JSON.stringify(body),
      createdAt: Date.now(),
      sendStatus: "stored",
    });
    return { weekKey: key, id, created: true };
  },
});

export const listEnabledSubs = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("newsletterSubs").collect();
    return rows
      .filter((r) => r.enabled && r.email)
      .map((r) => ({ userId: r.userId, email: r.email as string }));
  },
});

export const markDigestSent = internalMutation({
  args: {
    weekKey: v.string(),
    sendStatus: v.string(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("newsletterDigests")
      .withIndex("by_weekKey", (q) => q.eq("weekKey", args.weekKey))
      .first();
    if (!row) return { ok: false };
    await ctx.db.patch(row._id, {
      sendStatus: args.sendStatus,
      sentAt: args.sendStatus === "sent" || args.sendStatus === "partial" ? Date.now() : row.sentAt,
    });
    return { ok: true };
  },
});

type WeeklyResult = {
  weekKey: string;
  id?: unknown;
  created?: boolean;
  emailed: number;
  failed?: number;
  status: string;
};

/** Manual: `npx convex run newsletter:runWeeklyNow` */
export const runWeeklyNow = action({
  args: {},
  handler: async (ctx): Promise<WeeklyResult> =>
    ctx.runAction(internal.newsletter.weeklyRun, {}) as Promise<WeeklyResult>,
});

/** Weekly: build digest; email if RESEND_API_KEY set. */
export const weeklyRun = internalAction({
  args: {},
  handler: async (ctx): Promise<WeeklyResult> => {
    const built = (await ctx.runMutation(internal.newsletter.buildDigest, {})) as {
      weekKey: string;
      id?: unknown;
      created?: boolean;
    };
    const digests = await ctx.runQuery(internal.newsletter.getDigestByWeek, {
      weekKey: built.weekKey,
    });
    if (!digests) return { ...built, emailed: 0, status: "no_digest" };

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.RESEND_FROM?.trim() || "Facets <onboarding@resend.dev>";
    if (!apiKey) {
      await ctx.runMutation(internal.newsletter.markDigestSent, {
        weekKey: built.weekKey,
        sendStatus: "skipped_no_key",
      });
      return { ...built, emailed: 0, status: "skipped_no_key" };
    }

    const subs = await ctx.runQuery(internal.newsletter.listEnabledSubs, {});
    if (subs.length === 0) {
      await ctx.runMutation(internal.newsletter.markDigestSent, {
        weekKey: built.weekKey,
        sendStatus: "stored",
      });
      return { ...built, emailed: 0, status: "no_subs" };
    }

    const body = digests.body as {
      leftBlindspots: { title: string; slug: string }[];
      rightBlindspots: { title: string; slug: string }[];
    };
    const site = process.env.SITE_URL?.trim() || "https://facets.adityamer.dev";
    const lines = [
      `Facets blindspot digest — ${built.weekKey}`,
      "",
      "Left blindspots (under-covered on the left):",
      ...body.leftBlindspots.map((s) => `• ${s.title} — ${site}/story/${s.slug}`),
      "",
      "Right blindspots:",
      ...body.rightBlindspots.map((s) => `• ${s.title} — ${site}/story/${s.slug}`),
      "",
      `Manage subscription: ${site}/settings`,
    ];
    const text = lines.join("\n");

    let emailed = 0;
    let failed = 0;
    for (const sub of subs) {
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [sub.email],
            subject: `Facets blindspot digest ${built.weekKey}`,
            text,
          }),
        });
        if (res.ok) emailed++;
        else failed++;
      } catch {
        failed++;
      }
    }

    const sendStatus = failed === 0 ? "sent" : emailed > 0 ? "partial" : "stored";
    await ctx.runMutation(internal.newsletter.markDigestSent, {
      weekKey: built.weekKey,
      sendStatus,
    });
    return { ...built, emailed, failed, status: sendStatus };
  },
});

export const getDigestByWeek = internalQuery({
  args: { weekKey: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("newsletterDigests")
      .withIndex("by_weekKey", (q) => q.eq("weekKey", args.weekKey))
      .first();
    if (!row) return null;
    return {
      weekKey: row.weekKey,
      body: JSON.parse(row.bodyJson) as unknown,
      sendStatus: row.sendStatus,
    };
  },
});
