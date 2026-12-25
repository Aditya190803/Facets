import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { requireUserId } from "./lib/auth";
import { dayKey } from "./lib/time";
import { aiLimits, releaseAiCall, reserveAiCall, userKey } from "./lib/usage";

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    const limit = aiLimits().perUser;
    if (!identity) return { used: 0, limit };
    const row = await ctx.db
      .query("usage")
      .withIndex("by_key_day", (q) =>
        q.eq("key", userKey(identity.subject)).eq("day", dayKey(Date.now())),
      )
      .unique();
    return { used: row?.count ?? 0, limit };
  },
});

export const reserve = internalMutation({
  args: {},
  handler: async (ctx) => reserveAiCall(ctx, await requireUserId(ctx)),
});

export const release = internalMutation({
  args: { day: v.string() },
  handler: async (ctx, args) => releaseAiCall(ctx, await requireUserId(ctx), args.day),
});
