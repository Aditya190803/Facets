import { ConvexError, v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireUserId } from "./lib/auth";

async function outletRow(ctx: QueryCtx, externalId: string) {
  return ctx.db
    .query("outlets")
    .withIndex("by_externalId", (q) => q.eq("externalId", externalId))
    .first();
}

/** Ids of the outlets the reader follows. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const follows = await ctx.db
      .query("userFollows")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .take(300);
    const outletIds: string[] = [];
    for (const f of follows) {
      const outlet = await ctx.db.get(f.outletId);
      if (outlet) outletIds.push(outlet.externalId);
    }
    return { outletIds };
  },
});

export const setFollowing = mutation({
  args: { outletId: v.string(), following: v.boolean() },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const outlet = await outletRow(ctx, args.outletId);
    if (!outlet) throw new ConvexError("Outlet not found.");
    const existing = await ctx.db
      .query("userFollows")
      .withIndex("by_user_outlet", (q) => q.eq("userId", userId).eq("outletId", outlet._id))
      .first();
    if (args.following && !existing) {
      await ctx.db.insert("userFollows", { userId, outletId: outlet._id });
    } else if (!args.following && existing) {
      await ctx.db.delete(existing._id);
    }
  },
});
