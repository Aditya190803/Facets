import { eq, inArray } from "drizzle-orm";
import { outletForHost } from "../core/outletFromUrl";
import { normalizeDomain } from "../core/text";
import type { Db } from "../db/client";
import { outlets } from "../db/schema";

export type Outlet = typeof outlets.$inferSelect;

export async function listOutlets(db: Db): Promise<Outlet[]> {
  const rows = await db.select().from(outlets);
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

/** Resolves a host or URL to an outlet, trying parent domains and known aliases. */
export async function findOutletByDomain(db: Db, input: string): Promise<Outlet | null> {
  const seeded = outletForHost(input);
  if (seeded) {
    const [row] = await db.select().from(outlets).where(eq(outlets.id, seeded.id));
    return row ?? null;
  }
  const hosts: string[] = [];
  let host = normalizeDomain(input).slice(0, 253);
  for (; hosts.length < 5 && host.includes("."); host = host.slice(host.indexOf(".") + 1)) {
    hosts.push(host);
  }
  if (!hosts.length) return null;
  const rows = await db.select().from(outlets).where(inArray(outlets.domain, hosts));
  // The longest match is the most specific one.
  return rows.sort((a, b) => b.domain.length - a.domain.length)[0] ?? null;
}
