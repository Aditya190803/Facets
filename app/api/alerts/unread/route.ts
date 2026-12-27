import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/db/client";
import { unreadAlerts } from "@/server/alerts";

/** For the bell in the header, which sits on pages that are otherwise static. */
export async function GET() {
  const { userId } = await auth();
  const unread = userId ? await unreadAlerts(getDb(), userId) : 0;
  return Response.json({ unread }, { headers: { "Cache-Control": "private, no-store" } });
}
