import { and, desc, eq, gt } from "drizzle-orm";
import { DAY_MS } from "../core/time";
import type { Db } from "../db/client";
import { verifications } from "../db/schema";

type NewVerification = Omit<typeof verifications.$inferInsert, "id" | "createdAt">;

export async function saveVerification(db: Db, row: NewVerification) {
  await db.insert(verifications).values({ ...row, createdAt: Date.now() });
}

/** The same reader checking the same text within a day gets the same result. */
export async function recentVerification(
  db: Db,
  userId: string,
  contentHash: string,
): Promise<string | null> {
  const [row] = await db
    .select({ slug: verifications.slug })
    .from(verifications)
    .where(
      and(
        eq(verifications.userId, userId),
        eq(verifications.contentHash, contentHash),
        gt(verifications.createdAt, Date.now() - DAY_MS),
      ),
    )
    .orderBy(desc(verifications.createdAt))
    .limit(1);
  return row?.slug ?? null;
}

export async function listVerifications(db: Db, userId: string, limit = 200) {
  return db
    .select({
      id: verifications.id,
      slug: verifications.slug,
      claim: verifications.claim,
      veracity: verifications.veracity,
      createdAt: verifications.createdAt,
    })
    .from(verifications)
    .where(eq(verifications.userId, userId))
    .orderBy(desc(verifications.createdAt))
    .limit(limit);
}

/** Anyone with the link can read a result, but it never says whose it is. */
export async function verificationBySlug(db: Db, slug: string, viewerId: string | null) {
  const [row] = await db.select().from(verifications).where(eq(verifications.slug, slug));
  if (!row) return null;
  const { userId, contentHash: _, ...result } = row;
  return { ...result, isMine: userId === viewerId };
}
export type VerificationResult = NonNullable<Awaited<ReturnType<typeof verificationBySlug>>>;

/** Deletes a fact-check if it belongs to the reader; otherwise does nothing. */
export async function removeVerification(db: Db, userId: string, id: number) {
  await db
    .delete(verifications)
    .where(and(eq(verifications.id, id), eq(verifications.userId, userId)));
}
