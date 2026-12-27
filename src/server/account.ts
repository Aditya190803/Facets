import { eq } from "drizzle-orm";
import type { Db } from "../db/client";
import {
  newsletterSubs,
  outletFollows,
  ratingDisputes,
  topicAlerts,
  topicFollows,
  verifications,
} from "../db/schema";

/**
 * Deletes everything stored about one reader. Their AI counter stays until it expires a
 * week later, or deleting would reset the daily limit.
 */
export async function deleteUserData(db: Db, userId: string) {
  await db.transaction(async (tx) => {
    for (const table of [
      outletFollows,
      topicFollows,
      topicAlerts,
      verifications,
      ratingDisputes,
      newsletterSubs,
    ]) {
      await tx.delete(table).where(eq(table.userId, userId));
    }
  });
}
