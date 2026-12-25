import { v } from "convex/values";
import { internalQuery, mutation, query } from "./_generated/server";
import { normalizeBiasLabel, normalizeFactuality } from "./lib/biasScale";

async function requireUser(ctx: {
  auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
}) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated");
  return identity.subject;
}

export const submit = mutation({
  args: {
    outletDomain: v.string(),
    proposedBias: v.optional(v.string()),
    proposedFactuality: v.optional(v.string()),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const domain = args.outletDomain
      .trim()
      .toLowerCase()
      .replace(/^www\./, "");
    if (!domain || domain.length > 120) throw new Error("outlet domain required");
    const note = args.note.trim().slice(0, 2000);
    if (note.length < 8) throw new Error("note must be at least 8 characters");

    const outlet = (await ctx.db.query("outlets").collect()).find(
      (o) => o.domain.toLowerCase() === domain || o.domain.toLowerCase().endsWith(`.${domain}`),
    );

    await ctx.db.insert("ratingDisputes", {
      userId,
      outletDomain: domain,
      outletExternalId: outlet?.externalId,
      proposedBias: args.proposedBias ? normalizeBiasLabel(args.proposedBias) : undefined,
      proposedFactuality: args.proposedFactuality
        ? normalizeFactuality(args.proposedFactuality)
        : undefined,
      note,
      status: "open",
      createdAt: Date.now(),
    });
    return { ok: true };
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return { disputes: [] };
    const rows = await ctx.db
      .query("ratingDisputes")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .collect();
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return {
      disputes: rows.slice(0, 50).map((r) => ({
        id: r._id,
        outletDomain: r.outletDomain,
        proposedBias: r.proposedBias ?? null,
        proposedFactuality: r.proposedFactuality ?? null,
        note: r.note,
        status: r.status,
        createdAt: r.createdAt,
      })),
    };
  },
});

/** Admin/ops: `npx convex run disputes:listOpen` via dashboard internal if exposed later. */
export const listOpen = internalQuery({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("ratingDisputes")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .order("desc")
      .take(args.limit ?? 100);
    return { disputes: rows };
  },
});
