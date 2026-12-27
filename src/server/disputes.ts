import { and, count, desc, eq, sql } from "drizzle-orm";
import { normalizeBiasLabel } from "../core/biasScale";
import { UserError } from "../core/userError";
import type { Db } from "../db/client";
import { outlets, ratingDisputes } from "../db/schema";
import { findOutletByDomain } from "./outlets";

const MAX_OPEN_PER_USER = 20;

export type DisputeInput = { outletDomain: string; proposedBias?: string; note: string };

export async function submitDispute(db: Db, userId: string, input: DisputeInput) {
  const note = input.note.trim().slice(0, 2000);
  if (note.length < 20) throw new UserError("Please explain in at least 20 characters.");
  const outlet = await findOutletByDomain(db, input.outletDomain);
  if (!outlet) throw new UserError("We do not track that outlet yet.");

  await db.transaction(async (tx) => {
    // One reader's requests queue here, so the limit holds when several arrive at once.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`disputes:${userId}`}))`);
    const [{ open }] = await tx
      .select({ open: count() })
      .from(ratingDisputes)
      .where(and(eq(ratingDisputes.userId, userId), eq(ratingDisputes.status, "open")));
    if (open >= MAX_OPEN_PER_USER) {
      throw new UserError("You have many open suggestions. Please wait for a review.");
    }
    await tx.insert(ratingDisputes).values({
      userId,
      outletId: outlet.id,
      proposedBias: input.proposedBias ? normalizeBiasLabel(input.proposedBias) : null,
      note,
      status: "open",
      createdAt: Date.now(),
    });
  });
}

export async function listDisputes(db: Db, userId: string) {
  return db
    .select({
      id: ratingDisputes.id,
      outletName: outlets.name,
      proposedBias: ratingDisputes.proposedBias,
      status: ratingDisputes.status,
      createdAt: ratingDisputes.createdAt,
    })
    .from(ratingDisputes)
    .innerJoin(outlets, eq(outlets.id, ratingDisputes.outletId))
    .where(eq(ratingDisputes.userId, userId))
    .orderBy(desc(ratingDisputes.createdAt))
    .limit(50);
}

/** For maintainers, through scripts/job.ts. */
export async function openDisputes(db: Db) {
  return db
    .select({
      id: ratingDisputes.id,
      outlet: outlets.id,
      currentBias: outlets.biasLabel,
      proposedBias: ratingDisputes.proposedBias,
      note: ratingDisputes.note,
    })
    .from(ratingDisputes)
    .innerJoin(outlets, eq(outlets.id, ratingDisputes.outletId))
    .where(eq(ratingDisputes.status, "open"))
    .orderBy(desc(ratingDisputes.createdAt))
    .limit(100);
}

/** For maintainers. Accepted ratings survive later catalogue syncs. Returns true if one changed. */
export async function resolveDispute(db: Db, id: number, accept: boolean): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [dispute] = await tx
      .update(ratingDisputes)
      .set({ status: accept ? "applied" : "rejected" })
      .where(and(eq(ratingDisputes.id, id), eq(ratingDisputes.status, "open")))
      .returning();
    if (!dispute) throw new Error(`No open suggestion with id ${id}`);
    if (!accept || !dispute.proposedBias) return false;
    await tx
      .update(outlets)
      .set({ biasLabel: dispute.proposedBias, ratingSource: "community-review" })
      .where(eq(outlets.id, dispute.outletId));
    return true;
  });
}
