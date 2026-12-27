import { eq, notInArray, sql } from "drizzle-orm";
import { normalizeBiasLabel, normalizeFactuality } from "../core/biasScale";
import { parseExternalCsv, parseExternalJson } from "../core/externalRatings";
import { OUTLET_SEED } from "../core/outletCatalogue";
import type { Db } from "../db/client";
import { feeds, outlets } from "../db/schema";

/** Ratings from these sources belong to the catalogue; anything else is a local override. */
const fromCatalogue = sql`(${outlets.ratingSource} like 'manual-seed%' or ${outlets.ratingSource} = 'facets-editorial')`;

/**
 * Syncs outlets and feeds from the catalogue. Safe to rerun: ratings changed by a reader's
 * suggestion or an import are kept.
 */
export async function syncCatalogue(db: Db) {
  const ids = OUTLET_SEED.map((o) => o.id);
  await db.transaction(async (tx) => {
    const keepOverride = (column: "bias_label" | "factuality" | "rating_source") =>
      sql`case when ${fromCatalogue} then ${sql.raw(`excluded.${column}`)} else ${sql.raw(`outlets.${column}`)} end`;
    await tx
      .insert(outlets)
      .values(
        OUTLET_SEED.map((o) => ({
          id: o.id,
          name: o.name,
          domain: o.domain,
          biasLabel: normalizeBiasLabel(o.biasLabel),
          factuality: normalizeFactuality(o.factuality),
          ratingSource: o.ratingSource,
          ownership: o.ownershipCategory,
          country: o.country,
        })),
      )
      .onConflictDoUpdate({
        target: outlets.id,
        set: {
          name: sql`excluded.name`,
          domain: sql`excluded.domain`,
          ownership: sql`excluded.ownership`,
          country: sql`excluded.country`,
          biasLabel: keepOverride("bias_label"),
          factuality: keepOverride("factuality"),
          ratingSource: keepOverride("rating_source"),
        },
      });

    // A new URL must not inherit the old one's cache validators or failures.
    const ifSameUrl = (column: string, otherwise: string) =>
      sql.raw(`case when feeds.url = excluded.url then feeds.${column} else ${otherwise} end`);
    await tx
      .insert(feeds)
      .values(
        OUTLET_SEED.map((o) => ({
          outletId: o.id,
          url: o.feedUrl,
          enabled: o.enabled !== false,
        })),
      )
      .onConflictDoUpdate({
        target: feeds.outletId,
        set: {
          url: sql`excluded.url`,
          enabled: sql`excluded.enabled`,
          etag: ifSameUrl("etag", "null"),
          lastModified: ifSameUrl("last_modified", "null"),
          lastError: ifSameUrl("last_error", "null"),
          failCount: ifSameUrl("fail_count", "0"),
        },
      });
    await tx.update(feeds).set({ enabled: false }).where(notInArray(feeds.outletId, ids));
  });
  return ids.length;
}

/**
 * Overrides ratings from a CSV or JSON file you have the rights to use. AllSides, MBFC
 * and Ad Fontes data may not be redistributed without a licence.
 */
export async function importRatings(db: Db, format: "csv" | "json", payload: string) {
  const rows = format === "csv" ? parseExternalCsv(payload) : parseExternalJson(payload);
  let updated = 0;
  for (const { domain, ownershipCategory, ...ratings } of rows) {
    const hits = await db
      .update(outlets)
      .set({ ...ratings, ...(ownershipCategory ? { ownership: ownershipCategory } : {}) })
      .where(eq(outlets.domain, domain))
      .returning({ id: outlets.id });
    updated += hits.length;
  }
  return { updated, unmatched: rows.length - updated };
}
