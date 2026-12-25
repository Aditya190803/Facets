import type { Metadata } from "next";
import { SettingsPanel } from "@/components/account/SettingsPanel";
import { Page } from "@/components/layout/Page";
import { getOutlets } from "@/lib/stories";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  return (
    <Page narrow title="Settings">
      <SettingsPanel outlets={await getOutlets()} />
    </Page>
  );
}
