import { randomUUID } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import type { Db } from "../db/client";
import { jobLeases } from "../db/schema";

/**
 * Runs a job unless another run holds its lease, in which case it returns null. A crashed
 * run's lease expires by itself. Session locks would be simpler, but Neon's pooler drops them.
 */
export async function withLease<T>(
  db: Db,
  job: string,
  minutes: number,
  run: () => Promise<T>,
): Promise<T | null> {
  const owner = randomUUID();
  const now = Date.now();
  const lease = { owner, expiresAt: now + minutes * 60_000 };
  const claimed = await db
    .insert(jobLeases)
    .values({ job, ...lease })
    .onConflictDoUpdate({
      target: jobLeases.job,
      set: lease,
      setWhere: lt(jobLeases.expiresAt, now),
    })
    .returning();
  if (!claimed.length) return null;
  try {
    return await run();
  } finally {
    await db.delete(jobLeases).where(and(eq(jobLeases.job, job), eq(jobLeases.owner, owner)));
  }
}
