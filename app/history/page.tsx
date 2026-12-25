import type { Metadata } from "next";
import { HistoryList } from "@/components/account/HistoryList";
import { Page } from "@/components/layout/Page";

export const metadata: Metadata = { title: "My fact-checks", robots: { index: false } };

export default function HistoryPage() {
  return (
    <Page narrow title="My fact-checks">
      <HistoryList />
    </Page>
  );
}
