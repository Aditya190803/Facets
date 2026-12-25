import { v } from "convex/values";
import { query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { outletForHost } from "./lib/outletFromUrl";
import { normalizeDomain } from "./lib/text";

function present(row: Doc<"outlets">) {
  return {
    id: row.externalId,
    name: row.name,
    domain: row.domain,
    biasLabel: row.biasLabel,
    factuality: row.factuality,
    ownership: row.ownershipCategory ?? null,
    country: row.country ?? null,
    ratingSource: row.ratingSource ?? null,
  };
}

/** Resolves a host or URL to an outlet, trying parent domains and known aliases. */
export async function findOutletByDomain(ctx: QueryCtx, input: string) {
  const seeded = outletForHost(input);
  if (seeded) {
    return ctx.db
      .query("outlets")
      .withIndex("by_externalId", (q) => q.eq("externalId", seeded.id))
      .first();
  }
  let host = normalizeDomain(input).slice(0, 253);
  for (let depth = 0; depth < 5 && host.includes("."); depth++) {
    const hit = await ctx.db
      .query("outlets")
      .withIndex("by_domain", (q) => q.eq("domain", host))
      .first();
    if (hit) return hit;
    host = host.slice(host.indexOf(".") + 1);
  }
  return null;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("outlets").collect();
    return rows.map(present).sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const byDomain = query({
  args: { domain: v.string() },
  handler: async (ctx, args) => {
    const outlet = await findOutletByDomain(ctx, args.domain);
    return outlet ? present(outlet) : null;
  },
});
