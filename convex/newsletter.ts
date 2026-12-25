import { ConvexError, v } from "convex/values";
import { internalAction, internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { requireUserId } from "./lib/auth";
import { siteUrl } from "./lib/env";
import { escapeHtml } from "./lib/text";
import { DAY_MS, isoWeekKey } from "./lib/time";

type DigestStory = { slug: string; title: string; reason: string | null };
type DigestBody = { leftBlindspots: DigestStory[]; rightBlindspots: DigestStory[] };

const SEND_BATCH = 50;
/** Resend allows two requests a second on the free plan. */
const SEND_GAP_MS = 550;

export const mySubscription = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const row = await ctx.db
      .query("newsletterSubs")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .first();
    return {
      enabled: row?.enabled ?? false,
      email: identity.email ?? null,
      available: Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM?.trim()),
    };
  },
});

/** Only the account's own address can be subscribed, never one typed in for someone else. */
export const setSubscription = mutation({
  args: { enabled: v.boolean() },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const identity = await ctx.auth.getUserIdentity();
    const email = identity?.email?.trim().toLowerCase();
    if (args.enabled && (!email || identity?.emailVerified === false)) {
      throw new ConvexError("Your account needs a verified email address first.");
    }
    const existing = await ctx.db
      .query("newsletterSubs")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    const fields = {
      enabled: args.enabled,
      email,
      updatedAt: Date.now(),
      unsubscribeToken: existing?.unsubscribeToken ?? crypto.randomUUID(),
    };
    if (existing) await ctx.db.patch(existing._id, fields);
    else await ctx.db.insert("newsletterSubs", { userId, ...fields });
  },
});

export const unsubscribeByToken = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("newsletterSubs")
      .withIndex("by_token", (q) => q.eq("unsubscribeToken", args.token))
      .first();
    if (row?.enabled) await ctx.db.patch(row._id, { enabled: false, updatedAt: Date.now() });
  },
});

/** Creates this week's digest once; later calls return the stored one. */
export const ensureDigest = internalMutation({
  args: { weekKey: v.string() },
  handler: async (ctx, args): Promise<DigestBody> => {
    const existing = await ctx.db
      .query("newsletterDigests")
      .withIndex("by_weekKey", (q) => q.eq("weekKey", args.weekKey))
      .first();
    if (existing) return JSON.parse(existing.bodyJson) as DigestBody;

    const since = Date.now() - 7 * DAY_MS;
    const pick = async (side: string): Promise<DigestStory[]> => {
      const rows = await ctx.db
        .query("storyClusters")
        .withIndex("by_blindspot", (q) => q.eq("blindspotSide", side).gte("lastUpdatedAt", since))
        .order("desc")
        .take(100);
      return rows
        .sort((a, b) => (b.outletCount ?? 0) - (a.outletCount ?? 0))
        .slice(0, 6)
        .map((s) => ({
          slug: s.slug,
          title: s.canonicalTitle,
          reason: s.blindspotReason ?? null,
        }));
    };
    const body = { leftBlindspots: await pick("left"), rightBlindspots: await pick("right") };
    await ctx.db.insert("newsletterDigests", {
      weekKey: args.weekKey,
      bodyJson: JSON.stringify(body),
      createdAt: Date.now(),
      sendStatus: "stored",
    });
    return body;
  },
});

/**
 * Claims subscribers who have not had this week's issue, marking them before sending.
 * A crash can skip someone for a week, but nobody is emailed twice.
 */
export const claimRecipients = internalMutation({
  args: { weekKey: v.string() },
  handler: async (ctx, args) => {
    const claimed: { email: string; token: string }[] = [];
    for await (const sub of ctx.db.query("newsletterSubs")) {
      if (!sub.enabled || !sub.email || sub.lastSentWeek === args.weekKey) continue;
      const token = sub.unsubscribeToken ?? crypto.randomUUID();
      await ctx.db.patch(sub._id, { lastSentWeek: args.weekKey, unsubscribeToken: token });
      claimed.push({ email: sub.email, token });
      if (claimed.length >= SEND_BATCH) break;
    }
    return claimed;
  },
});

export const markDigest = internalMutation({
  args: { weekKey: v.string(), sendStatus: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("newsletterDigests")
      .withIndex("by_weekKey", (q) => q.eq("weekKey", args.weekKey))
      .first();
    if (!row) return;
    await ctx.db.patch(row._id, {
      sendStatus: args.sendStatus,
      ...(args.sendStatus === "sent" || args.sendStatus === "partial"
        ? { sentAt: Date.now() }
        : {}),
    });
  },
});

export function renderDigest(body: DigestBody, site: string, unsubscribeUrl: string) {
  const sections = [
    { title: "Little covered on the left", stories: body.leftBlindspots },
    { title: "Little covered on the right", stories: body.rightBlindspots },
  ].filter((s) => s.stories.length);
  const link = (s: DigestStory) => `${site}/story/${encodeURIComponent(s.slug)}`;

  const text = [
    "This week's blindspots: stories one side of the press barely covered.",
    ...sections.flatMap((s) => [
      "",
      s.title.toUpperCase(),
      ...s.stories.map((x) => `- ${x.title}\n  ${x.reason ?? ""}\n  ${link(x)}`),
    ]),
    "",
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join("\n");

  const html = `<div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#2b2320">
<h1 style="font-size:22px">This week's blindspots</h1>
<p>Stories one side of the press barely covered.</p>
${sections
  .map(
    (s) => `<h2 style="font-size:16px;margin-top:28px">${s.title}</h2>
${s.stories
  .map(
    (x) =>
      `<p style="margin:14px 0"><a href="${escapeHtml(link(x))}" style="color:#a94f2b;font-weight:bold">${escapeHtml(x.title)}</a><br><span style="font-size:13px;color:#6b5f59">${escapeHtml(x.reason ?? "")}</span></p>`,
  )
  .join("\n")}`,
  )
  .join("\n")}
<p style="font-size:12px;color:#6b5f59;margin-top:32px"><a href="${escapeHtml(unsubscribeUrl)}" style="color:#6b5f59">Unsubscribe</a></p>
</div>`;
  return { text, html };
}

/** Runs weekly. By hand: `npx convex run newsletter:weeklyRun`. Safe to run again. */
export const weeklyRun = internalAction({
  args: {},
  handler: async (ctx): Promise<{ status: string; emailed: number; failed: number }> => {
    const weekKey = isoWeekKey(Date.now());
    const body: DigestBody = await ctx.runMutation(internal.newsletter.ensureDigest, { weekKey });
    const finish = async (status: string, emailed = 0, failed = 0) => {
      await ctx.runMutation(internal.newsletter.markDigest, { weekKey, sendStatus: status });
      return { status, emailed, failed };
    };

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.RESEND_FROM?.trim();
    if (!apiKey || !from) return finish("skipped_no_key");
    if (!body.leftBlindspots.length && !body.rightBlindspots.length) return finish("stored");

    const functionsUrl = process.env.CONVEX_SITE_URL;
    let emailed = 0;
    let failed = 0;
    const recipients = await ctx.runMutation(internal.newsletter.claimRecipients, { weekKey });
    for (const { email, token } of recipients) {
      const unsubscribeUrl = `${functionsUrl}/unsubscribe?token=${token}`;
      const { text, html } = renderDigest(body, siteUrl(), unsubscribeUrl);
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from,
            to: [email],
            subject: "This week's news blindspots",
            text,
            html,
            headers: {
              "List-Unsubscribe": `<${unsubscribeUrl}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          }),
        });
        if (!res.ok) throw new Error(`Resend ${res.status}`);
        emailed++;
      } catch (e) {
        failed++;
        console.error("newsletter send failed", e instanceof Error ? e.message : e);
      }
      await new Promise((r) => setTimeout(r, SEND_GAP_MS));
    }
    if (recipients.length === SEND_BATCH) {
      await ctx.scheduler.runAfter(0, internal.newsletter.weeklyRun, {});
    }
    return finish(failed ? "partial" : emailed ? "sent" : "stored", emailed, failed);
  },
});
