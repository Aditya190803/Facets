import { mutation } from "./_generated/server";
import { requireUserId } from "./lib/auth";

const BATCH = 300;
const TABLES = [
  "userFollows",
  "userBiasProfile",
  "userTopicFollows",
  "verifications",
  "ratingDisputes",
  "topicAlerts",
  "newsletterSubs",
] as const;

/** Deletes everything stored about the caller, in batches. Call until `done` is true. */
export const deleteMyData = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    let budget = BATCH;
    for (const table of TABLES) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .take(budget);
      for (const row of rows) await ctx.db.delete(row._id);
      budget -= rows.length;
      if (budget <= 0) return { done: false };
    }
    return { done: true };
  },
});
