import { v } from "convex/values";
import { query } from "./_generated/server";
import type { BiasLabel } from "./lib/aggregationTypes";

function mapOutlet(row: {
  externalId: string;
  name: string;
  domain: string;
  biasLabel: string;
  factuality: string;
  ownershipCategory?: string;
  ratingSource?: string;
}) {
  return {
    id: row.externalId,
    name: row.name,
    domain: row.domain,
    biasLabel: row.biasLabel as BiasLabel,
    factuality: row.factuality,
    ownershipCategory: row.ownershipCategory ?? null,
    ratingSource: row.ratingSource ?? null,
  };
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("outlets").collect();
    return { outlets: rows.map(mapOutlet) };
  },
});

/** Public lookup for browser extension / tools — match by domain. */
export const byDomain = query({
  args: { domain: v.string() },
  handler: async (ctx, args) => {
    const raw = args.domain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0];
    if (!raw) return { outlet: null };
    const rows = await ctx.db.query("outlets").collect();
    const hit =
      rows.find((o) => o.domain.toLowerCase() === raw) ||
      rows.find((o) => raw.endsWith(`.${o.domain.toLowerCase()}`)) ||
      rows.find((o) => o.domain.toLowerCase().endsWith(`.${raw}`));
    return { outlet: hit ? mapOutlet(hit) : null };
  },
});
