import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { intEnv } from "./lib/env";
import { refreshStory, removeFromIndex } from "./lib/storyRollup";
import { DAY_MS, dayKey } from "./lib/time";

const STORY_BATCH = 40;
const ROW_BATCH = 200;
/** Stories only one outlet covered are never listed, so they are kept briefly. */
const SINGLE_SOURCE_DAYS = 7;

async function deleteStory(ctx: MutationCtx, story: Doc<"storyClusters">) {
  const links = await ctx.db
    .query("storyArticles")
    .withIndex("by_story", (q) => q.eq("storyId", story._id))
    .take(200);
  for (const link of links) {
    if (await ctx.db.get(link.articleId)) await ctx.db.delete(link.articleId);
    await ctx.db.delete(link._id);
  }
  const redirects = await ctx.db
    .query("storyRedirects")
    .withIndex("by_story", (q) => q.eq("storyId", story._id))
    .take(200);
  for (const row of redirects) await ctx.db.delete(row._id);
  await removeFromIndex(ctx, story._id);
  await ctx.db.delete(story._id);
}

/** Deletes expired stories, alerts and usage counters. Reschedules itself until done. */
export const prune = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const retentionDays = Math.max(SINGLE_SOURCE_DAYS, intEnv("STORY_RETENTION_DAYS", 60));
    const cutoff = now - retentionDays * DAY_MS;
    let more = false;

    // `undefined` covers rows written before the rollup fields existed.
    for (const [multi, before] of [
      [false, now - SINGLE_SOURCE_DAYS * DAY_MS],
      [undefined, now - SINGLE_SOURCE_DAYS * DAY_MS],
      [true, cutoff],
    ] as const) {
      const stories = await ctx.db
        .query("storyClusters")
        .withIndex("by_multi", (q) => q.eq("multiSource", multi).lt("lastUpdatedAt", before))
        .take(STORY_BATCH);
      for (const story of stories) await deleteStory(ctx, story);
      more ||= stories.length === STORY_BATCH;
    }

    const alerts = await ctx.db
      .query("topicAlerts")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", cutoff))
      .take(ROW_BATCH);
    for (const row of alerts) await ctx.db.delete(row._id);

    const usage = await ctx.db
      .query("usage")
      .withIndex("by_day", (q) => q.lt("day", dayKey(now - 7 * DAY_MS)))
      .take(ROW_BATCH);
    for (const row of usage) await ctx.db.delete(row._id);

    more ||= alerts.length === ROW_BATCH || usage.length === ROW_BATCH;
    if (more) await ctx.scheduler.runAfter(0, internal.maintenance.prune, {});
  },
});

/**
 * Recomputes derived story fields: run once after upgrading from a version without
 * them, and after changing outlet ratings. `npx convex run maintenance:rebuildStories`
 */
export const rebuildStories = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("storyClusters")
      .withIndex("by_lastUpdated")
      .order("desc")
      .paginate({ cursor: args.cursor ?? null, numItems: STORY_BATCH });
    for (const story of page.page) await refreshStory(ctx, story._id);
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.maintenance.rebuildStories, {
        cursor: page.continueCursor,
      });
    } else {
      await ctx.runMutation(internal.stories.publishFeed, {});
    }
    return { rebuilt: page.page.length, done: page.isDone };
  },
});

/**
 * Runs after every production deploy. Syncs the outlet catalogue, and on a database
 * without a feed yet, builds one from existing stories and fetches the news.
 */
export const afterDeploy = internalMutation({
  args: {},
  handler: async (ctx) => {
    await ctx.runMutation(internal.seed.seedOutlets, {});
    if (await ctx.db.query("feedSnapshot").first()) return;
    await ctx.scheduler.runAfter(0, internal.maintenance.rebuildStories, {});
    await ctx.scheduler.runAfter(0, internal.ingest.run, {});
  },
});
