import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { MAX_SLUG, TAGS } from "@/lib/tags";

const MAX_SLUGS = 5000;
const digest = (s: string) => createHash("sha256").update(s).digest();

function authorized(req: Request): boolean {
  const secret = process.env.REVALIDATE_SECRET?.trim();
  const given = req.headers.get("authorization") ?? "";
  // Hashing gives both sides the same length, which the comparison needs.
  return Boolean(secret) && timingSafeEqual(digest(given), digest(`Bearer ${secret}`));
}

/**
 * Called by scripts/job.ts after the database changes. Pages keep serving what they have
 * and refresh in the background, so they stay up even if the database does not.
 */
export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { slugs?: unknown; all?: unknown } | null;
  if (body?.all === true) {
    revalidateTag(TAGS.all, "max");
    return Response.json({ refreshed: "all" });
  }
  const slugs = (Array.isArray(body?.slugs) ? body.slugs : [])
    .filter((s): s is string => typeof s === "string" && s.length <= MAX_SLUG)
    .slice(0, MAX_SLUGS);
  revalidateTag(TAGS.feed, "max");
  for (const slug of slugs) revalidateTag(TAGS.story(slug), "max");
  return Response.json({ refreshed: slugs.length });
}
