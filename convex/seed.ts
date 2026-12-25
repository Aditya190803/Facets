import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { OUTLET_SEED } from "./seedData";
import { normalizeBiasLabel, normalizeFactuality } from "./lib/biasScale";
import { parseExternalCsv, parseExternalJson } from "./lib/externalRatings";

/** Ratings from these sources belong to the catalogue; anything else is a local override. */
const isCatalogueRating = (source: string | undefined) =>
  !source || source.startsWith("manual-seed") || source === "facets-editorial";

/**
 * Syncs outlets and feeds from the catalogue. Safe to rerun: ratings changed by a
 * dispute or an import are kept. `npx convex run seed:seedOutlets`
 */
export const seedOutlets = internalMutation({
  args: {},
  handler: async (ctx) => {
    let created = 0;
    for (const row of OUTLET_SEED) {
      const base = {
        name: row.name,
        domain: row.domain,
        ownershipCategory: row.ownershipCategory,
        country: row.country,
      };
      const ratings = {
        biasLabel: normalizeBiasLabel(row.biasLabel),
        factuality: normalizeFactuality(row.factuality),
        ratingSource: row.ratingSource,
      };
      const outlet = await ctx.db
        .query("outlets")
        .withIndex("by_externalId", (q) => q.eq("externalId", row.id))
        .first();
      let outletId = outlet?._id;
      if (outlet) {
        await ctx.db.patch(outlet._id, {
          ...base,
          ...(isCatalogueRating(outlet.ratingSource) ? ratings : {}),
        });
      } else {
        outletId = await ctx.db.insert("outlets", { externalId: row.id, ...base, ...ratings });
        created++;
      }

      const externalId = `feed-${row.id}`;
      const enabled = row.enabled !== false;
      const feed = await ctx.db
        .query("feeds")
        .withIndex("by_externalId", (q) => q.eq("externalId", externalId))
        .first();
      if (!feed) {
        await ctx.db.insert("feeds", {
          externalId,
          outletId: outletId!,
          url: row.feedUrl,
          pollIntervalSec: 1800,
          enabled,
        });
      } else if (feed.url !== row.feedUrl) {
        // A new URL must not inherit the old one's cache validators or failures.
        await ctx.db.patch(feed._id, {
          url: row.feedUrl,
          enabled,
          failCount: undefined,
          lastError: undefined,
          lastEtag: undefined,
          lastModified: undefined,
        });
      } else {
        await ctx.db.patch(feed._id, { enabled });
      }
    }

    const known = new Set(OUTLET_SEED.map((o) => `feed-${o.id}`));
    let disabled = 0;
    for (const feed of await ctx.db.query("feeds").collect()) {
      if (feed.enabled && !known.has(feed.externalId)) {
        await ctx.db.patch(feed._id, { enabled: false });
        disabled++;
      }
    }
    return { created, total: OUTLET_SEED.length, disabled };
  },
});

/**
 * Overrides ratings from a CSV or JSON string you have the rights to use. AllSides, MBFC
 * and Ad Fontes data may not be redistributed without a licence.
 */
export const importExternalRatings = internalMutation({
  args: { format: v.union(v.literal("csv"), v.literal("json")), payload: v.string() },
  handler: async (ctx, args) => {
    const rows =
      args.format === "csv" ? parseExternalCsv(args.payload) : parseExternalJson(args.payload);
    let patched = 0;
    for (const row of rows) {
      const outlet = await ctx.db
        .query("outlets")
        .withIndex("by_domain", (q) => q.eq("domain", row.domain))
        .first();
      if (!outlet) continue;
      await ctx.db.patch(outlet._id, {
        biasLabel: row.biasLabel,
        factuality: row.factuality,
        ratingSource: row.ratingSource,
        ownershipCategory: row.ownershipCategory ?? outlet.ownershipCategory,
      });
      patched++;
    }
    if (patched) await ctx.scheduler.runAfter(0, internal.maintenance.rebuildStories, {});
    return { patched, missed: rows.length - patched };
  },
});
