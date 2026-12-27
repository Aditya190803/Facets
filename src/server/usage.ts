import { and, eq, lt, sql } from "drizzle-orm";
import { intEnv } from "../core/env";
import { dayKey } from "../core/time";
import { UserError } from "../core/userError";
import type { Db } from "../db/client";
import { usage } from "../db/schema";

/** Everything is free; these caps only stop one account (or a spike) draining the AI budget. */
export function aiLimits() {
  return {
    perUser: intEnv("AI_DAILY_LIMIT_PER_USER", 20),
    global: intEnv("AI_DAILY_LIMIT_GLOBAL", 1000),
  };
}

const userKey = (userId: string) => `ai:${userId}`;
const GLOBAL_KEY = "ai:*";

/** Adds one in a single statement, so simultaneous requests cannot pass the limit. */
async function claim(tx: Db, key: string, day: string, limit: number): Promise<boolean> {
  if (limit < 1) return false;
  const rows = await tx
    .insert(usage)
    .values({ day, key, count: 1 })
    .onConflictDoUpdate({
      target: [usage.day, usage.key],
      set: { count: sql`${usage.count} + 1` },
      setWhere: lt(usage.count, limit),
    })
    .returning({ count: usage.count });
  return rows.length > 0;
}

/** Claims one AI call before it is made. Returns the day it counts against. */
export async function reserveAiCall(db: Db, userId: string): Promise<string> {
  const day = dayKey(Date.now());
  const limits = aiLimits();
  // Throwing rolls back, so a call refused by the shared limit does not count against the reader.
  await db.transaction(async (tx) => {
    if (!(await claim(tx, userKey(userId), day, limits.perUser))) {
      throw new UserError(
        `You have used today's ${limits.perUser} AI requests. The limit resets at midnight UTC.`,
      );
    }
    if (!(await claim(tx, GLOBAL_KEY, day, limits.global))) {
      throw new UserError(
        "Facets has reached its shared AI budget for today. Please try again tomorrow.",
      );
    }
  });
  return day;
}

/** Hands the call back when the provider failed. */
export async function releaseAiCall(db: Db, userId: string, day: string) {
  await db.transaction(async (tx) => {
    // Same order as reserving, so the two cannot deadlock.
    for (const key of [userKey(userId), GLOBAL_KEY]) {
      await tx
        .update(usage)
        .set({ count: sql`greatest(${usage.count} - 1, 0)` })
        .where(and(eq(usage.day, day), eq(usage.key, key)));
    }
  });
}

export async function usageToday(db: Db, userId: string) {
  const [row] = await db
    .select({ count: usage.count })
    .from(usage)
    .where(and(eq(usage.day, dayKey(Date.now())), eq(usage.key, userKey(userId))));
  return { used: row?.count ?? 0, limit: aiLimits().perUser };
}
