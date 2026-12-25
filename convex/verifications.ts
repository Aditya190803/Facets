import { v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireUserId } from "./lib/auth";
import { safeHttpUrl } from "./lib/text";
import { DAY_MS } from "./lib/time";

type Stored = {
  data?: {
    explanation?: string;
    correctedInfo?: string;
    sources?: { name?: string; url?: string }[];
  };
  contentPreview?: string;
  articleUrl?: string;
};

function present(row: Doc<"verifications">) {
  let stored: Stored = {};
  try {
    stored = JSON.parse(row.resultJson) as Stored;
  } catch {
    // Unreadable legacy row: show the verdict without details.
  }
  const sources = [];
  for (const s of stored.data?.sources ?? []) {
    const url = safeHttpUrl(s.url);
    if (url) sources.push({ name: s.name || new URL(url).hostname, url });
  }
  return {
    id: row._id,
    slug: row.slug ?? row.contentHash,
    claim: stored.contentPreview ?? "Fact check",
    articleUrl: safeHttpUrl(stored.articleUrl),
    veracity: row.veracity,
    // Some early rows stored confidence as 0..1.
    confidence: Math.round(row.confidence <= 1 ? row.confidence * 100 : row.confidence),
    explanation: stored.data?.explanation ?? "",
    correctedInfo: stored.data?.correctedInfo ?? null,
    sources,
    createdAt: row.createdAt,
  };
}

export const save = internalMutation({
  args: {
    userId: v.string(),
    slug: v.string(),
    contentHash: v.string(),
    veracity: v.string(),
    confidence: v.number(),
    resultJson: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("verifications", { ...args, createdAt: Date.now(), shareable: true });
  },
});

/** The same reader checking the same text within a day gets the same result. */
export const findRecent = internalQuery({
  args: { userId: v.string(), contentHash: v.string() },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("verifications")
      .withIndex("by_contentHash", (q) => q.eq("contentHash", args.contentHash))
      .order("desc")
      .take(20);
    const hit = rows.find(
      (r) => r.userId === args.userId && r.shareable && r.createdAt > Date.now() - DAY_MS,
    );
    return hit?.slug ?? null;
  },
});

export const listMine = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const rows = await ctx.db
      .query("verifications")
      .withIndex("by_user_created", (q) => q.eq("userId", userId))
      .order("desc")
      .take(Math.min(Math.max(1, args.limit ?? 50), 200));
    return rows.map(present);
  },
});

/** Anyone with the link can read a shareable result. Older ones stay private to their owner. */
export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const rows = await ctx.db
      .query("verifications")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .order("desc")
      .take(20);
    const row = rows.find((r) => r.shareable || (identity && r.userId === identity.subject));
    return row ? { ...present(row), isMine: row.userId === identity?.subject } : null;
  },
});

export const remove = mutation({
  args: { id: v.id("verifications") },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const row = await ctx.db.get(args.id);
    if (row?.userId === userId) await ctx.db.delete(row._id);
  },
});
