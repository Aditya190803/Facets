import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { requireUserId } from "./lib/auth";
import { normalizeBiasLabel, normalizeFactuality } from "./lib/biasScale";
import { normalizeDomain } from "./lib/text";
import { findOutletByDomain } from "./outlets";

const MAX_OPEN_PER_USER = 20;

export const submit = mutation({
  args: {
    outletDomain: v.string(),
    proposedBias: v.optional(v.string()),
    proposedFactuality: v.optional(v.string()),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const domain = normalizeDomain(args.outletDomain);
    const note = args.note.trim().slice(0, 2000);
    if (note.length < 20) throw new ConvexError("Please explain in at least 20 characters.");
    const outlet = await findOutletByDomain(ctx, domain);
    if (!outlet) throw new ConvexError("We do not track that outlet yet.");

    const mine = await ctx.db
      .query("ratingDisputes")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(200);
    if (mine.filter((d) => d.status === "open").length >= MAX_OPEN_PER_USER) {
      throw new ConvexError("You have many open suggestions. Please wait for a review.");
    }

    await ctx.db.insert("ratingDisputes", {
      userId,
      outletDomain: outlet.domain,
      outletExternalId: outlet.externalId,
      proposedBias: args.proposedBias ? normalizeBiasLabel(args.proposedBias) : undefined,
      proposedFactuality: args.proposedFactuality
        ? normalizeFactuality(args.proposedFactuality)
        : undefined,
      note,
      status: "open",
      createdAt: Date.now(),
    });
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const rows = await ctx.db
      .query("ratingDisputes")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(50);
    return rows.map((r) => ({
      id: r._id,
      outletDomain: r.outletDomain,
      proposedBias: r.proposedBias ?? null,
      status: r.status,
      createdAt: r.createdAt,
    }));
  },
});

/** Maintainers: `npx convex run disputes:listOpen` */
export const listOpen = internalQuery({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) =>
    ctx.db
      .query("ratingDisputes")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .order("desc")
      .take(args.limit ?? 100),
});

/** Maintainers: `npx convex run disputes:resolve '{"id":"...","accept":true}'` */
export const resolve = internalMutation({
  args: { id: v.id("ratingDisputes"), accept: v.boolean() },
  handler: async (ctx, args) => {
    const dispute = await ctx.db.get(args.id);
    if (!dispute) throw new ConvexError("Dispute not found");
    if (args.accept) {
      const outlet = await findOutletByDomain(ctx, dispute.outletDomain);
      if (!outlet) throw new ConvexError("Outlet not found");
      await ctx.db.patch(outlet._id, {
        ...(dispute.proposedBias ? { biasLabel: dispute.proposedBias } : {}),
        ...(dispute.proposedFactuality ? { factuality: dispute.proposedFactuality } : {}),
        ratingSource: "community-review",
      });
      await ctx.scheduler.runAfter(0, internal.maintenance.rebuildStories, {});
    }
    await ctx.db.patch(dispute._id, { status: args.accept ? "applied" : "rejected" });
  },
});
