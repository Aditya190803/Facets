import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { HistoryList } from "@/components/account/HistoryList";
import { Page } from "@/components/layout/Page";
import { getDb } from "@/db/client";
import { listVerifications } from "@/server/verifications";

export const metadata: Metadata = { title: "My fact-checks", robots: { index: false } };

export default async function HistoryPage() {
  const { userId } = await auth.protect();
  return (
    <Page narrow title="My fact-checks">
      <HistoryList rows={await listVerifications(getDb(), userId)} />
    </Page>
  );
}
