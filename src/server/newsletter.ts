import { and, desc, eq, gte, inArray, ne, or, isNull } from "drizzle-orm";
import { escapeHtml } from "../core/text";
import { DAY_MS, isoWeekKey } from "../core/time";
import { UserError } from "../core/userError";
import type { Db } from "../db/client";
import {
  newsletterDigests,
  newsletterSubs,
  stories,
  type DigestBody,
  type DigestStory,
} from "../db/schema";
import { siteUrl } from "../lib/brand";

const SEND_BATCH = 50;
/** Resend allows two requests a second on the free plan. */
const SEND_GAP_MS = 550;

export type AccountEmail = { address: string; verified: boolean };

function emailSettings() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM?.trim();
  return apiKey && from ? { apiKey, from } : null;
}

export async function subscription(db: Db, userId: string) {
  const [row] = await db
    .select({ enabled: newsletterSubs.enabled, email: newsletterSubs.email })
    .from(newsletterSubs)
    .where(eq(newsletterSubs.userId, userId));
  return {
    enabled: row?.enabled ?? false,
    email: row?.email ?? null,
    available: emailSettings() !== null,
  };
}

/** Only the account's own address can be subscribed, never one typed in for someone else. */
export async function subscribe(db: Db, userId: string, email: AccountEmail | null) {
  if (!email?.verified) {
    throw new UserError("Your account needs a verified email address first.");
  }
  const fields = {
    email: email.address.trim().toLowerCase(),
    enabled: true,
    updatedAt: Date.now(),
  };
  await db
    .insert(newsletterSubs)
    .values({ userId, ...fields })
    .onConflictDoUpdate({ target: newsletterSubs.userId, set: fields });
}

export async function unsubscribe(db: Db, userId: string) {
  await db
    .update(newsletterSubs)
    .set({ enabled: false, updatedAt: Date.now() })
    .where(eq(newsletterSubs.userId, userId));
}

/** From the link in an email, which works without signing in. */
export async function unsubscribeByToken(db: Db, token: string) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) return;
  await db
    .update(newsletterSubs)
    .set({ enabled: false, updatedAt: Date.now() })
    .where(eq(newsletterSubs.unsubscribeToken, token));
}

/** Creates this week's digest once, so everyone gets the same issue. Null when it is empty. */
export async function ensureDigest(db: Db, weekKey: string): Promise<DigestBody | null> {
  const stored = async () => {
    const [row] = await db
      .select({ body: newsletterDigests.body })
      .from(newsletterDigests)
      .where(eq(newsletterDigests.weekKey, weekKey));
    return row?.body ?? null;
  };
  const existing = await stored();
  if (existing) return existing;

  const since = Date.now() - 7 * DAY_MS;
  const pick = (side: "left" | "right"): Promise<DigestStory[]> =>
    db
      .select({ slug: stories.slug, title: stories.title, reason: stories.blindspotReason })
      .from(stories)
      .where(and(eq(stories.blindspotSide, side), gte(stories.lastUpdatedAt, since)))
      .orderBy(desc(stories.outletCount), desc(stories.lastUpdatedAt))
      .limit(6);
  const body = { leftBlindspots: await pick("left"), rightBlindspots: await pick("right") };
  if (!body.leftBlindspots.length && !body.rightBlindspots.length) return null;
  await db
    .insert(newsletterDigests)
    .values({ weekKey, body, createdAt: Date.now() })
    .onConflictDoNothing();
  return stored();
}

/**
 * Claims subscribers who have not had this week's issue, marking them before sending.
 * A crash can skip someone for a week, but nobody is emailed twice.
 */
export async function claimRecipients(db: Db, weekKey: string) {
  const due = db
    .select({ userId: newsletterSubs.userId })
    .from(newsletterSubs)
    .where(
      and(
        eq(newsletterSubs.enabled, true),
        or(isNull(newsletterSubs.lastSentWeek), ne(newsletterSubs.lastSentWeek, weekKey)),
      ),
    )
    .limit(SEND_BATCH)
    .for("update", { skipLocked: true });
  return db
    .update(newsletterSubs)
    .set({ lastSentWeek: weekKey })
    .where(inArray(newsletterSubs.userId, due))
    .returning({ email: newsletterSubs.email, token: newsletterSubs.unsubscribeToken });
}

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

  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#0f1319">
<h1 style="font-size:22px">This week's blindspots</h1>
<p>Stories one side of the press barely covered.</p>
${sections
  .map(
    (s) => `<h2 style="font-size:16px;margin-top:28px">${s.title}</h2>
${s.stories
  .map(
    (x) =>
      `<p style="margin:14px 0"><a href="${escapeHtml(link(x))}" style="color:#0f1319;font-weight:bold">${escapeHtml(x.title)}</a><br><span style="font-size:13px;color:#515967">${escapeHtml(x.reason ?? "")}</span></p>`,
  )
  .join("\n")}`,
  )
  .join("\n")}
<p style="font-size:12px;color:#515967;margin-top:32px"><a href="${escapeHtml(unsubscribeUrl)}" style="color:#515967">Unsubscribe</a></p>
</div>`;
  return { text, html };
}

/** Sends this week's issue to everyone who has not had it. Safe to run again. */
export async function sendNewsletter(db: Db) {
  const settings = emailSettings();
  if (!settings) return { status: "email is not configured", emailed: 0, failed: 0 };
  const weekKey = isoWeekKey(Date.now());
  const body = await ensureDigest(db, weekKey);
  if (!body) return { status: "no blindspots this week", emailed: 0, failed: 0 };

  let emailed = 0;
  let failed = 0;
  for (;;) {
    const recipients = await claimRecipients(db, weekKey);
    if (!recipients.length) return { status: "done", emailed, failed };
    for (const { email, token } of recipients) {
      const unsubscribeUrl = `${siteUrl()}/unsubscribe?token=${token}`;
      const { text, html } = renderDigest(body, siteUrl(), unsubscribeUrl);
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          signal: AbortSignal.timeout(20_000),
          headers: {
            Authorization: `Bearer ${settings.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: settings.from,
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
  }
}
