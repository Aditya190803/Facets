import { ConvexError } from "convex/values";
import type { MutationCtx } from "../_generated/server";
import { intEnv } from "./env";
import { dayKey } from "./time";

/** Everything is free; these caps only stop one account (or a spike) draining the AI budget. */
export function aiLimits() {
  return {
    perUser: intEnv("AI_DAILY_LIMIT_PER_USER", 20),
    global: intEnv("AI_DAILY_LIMIT_GLOBAL", 1000),
  };
}

export const userKey = (userId: string) => `ai:${userId}`;
export const GLOBAL_KEY = "ai:*";

async function bump(ctx: MutationCtx, key: string, day: string, by: number, limit?: number) {
  const row = await ctx.db
    .query("usage")
    .withIndex("by_key_day", (q) => q.eq("key", key).eq("day", day))
    .unique();
  const count = row?.count ?? 0;
  if (limit !== undefined && count + by > limit) return false;
  const next = Math.max(0, count + by);
  if (row) await ctx.db.patch(row._id, { count: next });
  else await ctx.db.insert("usage", { key, day, count: next });
  return true;
}

/** Claims one AI call before it is made, so parallel requests cannot slip past the cap. */
export async function reserveAiCall(ctx: MutationCtx, userId: string): Promise<string> {
  const day = dayKey(Date.now());
  const limits = aiLimits();
  if (!(await bump(ctx, userKey(userId), day, 1, limits.perUser))) {
    throw new ConvexError(
      `You have used today's ${limits.perUser} AI requests. The limit resets at midnight UTC.`,
    );
  }
  if (!(await bump(ctx, GLOBAL_KEY, day, 1, limits.global))) {
    throw new ConvexError(
      "Facets has reached its shared AI budget for today. Please try again tomorrow.",
    );
  }
  return day;
}

/** Hands the call back when the provider failed. */
export async function releaseAiCall(ctx: MutationCtx, userId: string, day: string) {
  await bump(ctx, userKey(userId), day, -1);
  await bump(ctx, GLOBAL_KEY, day, -1);
}
