import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { OUTLET_IDS, OUTLET_SEED } from "./seedData";
import { parseOutletRatingsCsv, type RatingRow } from "./data/outletRatings";
import { normalizeBiasLabel, normalizeFactuality } from "./lib/biasScale";
import { parseExternalCsv, parseExternalJson } from "./lib/externalRatings";

async function applyRatingRows(ctx: MutationCtx, rows: RatingRow[]) {
  const outlets = await ctx.db.query("outlets").collect();
  const byDomain = new Map(outlets.map((o) => [o.domain.toLowerCase(), o]));
  let patched = 0;
  let missed = 0;
  for (const row of rows) {
    const outlet = byDomain.get(row.domain);
    if (!outlet) {
      missed++;
      continue;
    }
    await ctx.db.patch(outlet._id, {
      biasLabel: normalizeBiasLabel(row.biasLabel),
      factuality: normalizeFactuality(row.factuality),
      ratingSource: row.ratingSource,
      ownershipCategory: row.ownershipCategory ?? outlet.ownershipCategory,
    });
    patched++;
  }
  return { patched, missed, total: rows.length };
}

export const seedOutlets = internalMutation({
  args: {},
  handler: async (ctx) => {
    let n = 0;
    for (const row of OUTLET_SEED) {
      const existing = await ctx.db
        .query("outlets")
        .withIndex("by_externalId", (q) => q.eq("externalId", row.id))
        .first();
      let outletId = existing?._id;
      if (!outletId) {
        outletId = await ctx.db.insert("outlets", {
          externalId: row.id,
          name: row.name,
          domain: row.domain,
          biasLabel: normalizeBiasLabel(row.biasLabel),
          factuality: normalizeFactuality(row.factuality),
          ratingSource: row.ratingSource,
          ownershipCategory: row.ownershipCategory,
        });
        n++;
      } else {
        await ctx.db.patch(outletId, {
          name: row.name,
          domain: row.domain,
          biasLabel: normalizeBiasLabel(row.biasLabel),
          factuality: normalizeFactuality(row.factuality),
          ratingSource: row.ratingSource,
          ownershipCategory: row.ownershipCategory,
        });
      }
      const feedExt = `feed-${row.id}`;
      const feedExisting = await ctx.db
        .query("feeds")
        .withIndex("by_externalId", (q) => q.eq("externalId", feedExt))
        .first();
      if (!feedExisting) {
        await ctx.db.insert("feeds", {
          externalId: feedExt,
          outletId,
          url: row.feedUrl,
          pollIntervalSec: 900,
          enabled: true,
        });
      } else {
        await ctx.db.patch(feedExisting._id, { url: row.feedUrl, enabled: true });
      }
    }
    let disabled = 0;
    const feeds = await ctx.db.query("feeds").collect();
    for (const feed of feeds) {
      const outlet = await ctx.db.get(feed.outletId);
      if (!outlet || !OUTLET_IDS.has(outlet.externalId)) {
        if (feed.enabled) {
          await ctx.db.patch(feed._id, { enabled: false });
          disabled++;
        }
      }
    }
    return { outletsUpserted: n, total: OUTLET_SEED.length, feedsDisabled: disabled };
  },
});

/** Apply CSV-shaped rating overrides by domain. `npx convex run seed:importRatings` */
export const importRatings = internalMutation({
  args: {},
  handler: async (ctx) => applyRatingRows(ctx, parseOutletRatingsCsv()),
});

/**
 * Import licensed third-party dump (CSV or JSON string).
 * Does not scrape AllSides/MBFC — paste only data you have rights to use.
 */
export const importExternalRatings = internalMutation({
  args: {
    format: v.union(v.literal("csv"), v.literal("json")),
    payload: v.string(),
  },
  handler: async (ctx, args) => {
    const rows =
      args.format === "csv" ? parseExternalCsv(args.payload) : parseExternalJson(args.payload);
    if (rows.length === 0)
      return { patched: 0, missed: 0, total: 0, error: "no rows parsed" as const };
    return applyRatingRows(ctx, rows);
  },
});
