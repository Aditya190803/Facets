import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { SettingsPanel } from "@/components/account/SettingsPanel";
import { Page } from "@/components/layout/Page";
import { getDb } from "@/db/client";
import { getOutlets } from "@/lib/stories";
import { listDisputes } from "@/server/disputes";
import { subscription } from "@/server/newsletter";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage() {
  const { userId } = await auth.protect();
  const [outlets, mine, disputes] = await Promise.all([
    getOutlets(),
    subscription(getDb(), userId),
    listDisputes(getDb(), userId),
  ]);
  return (
    <Page narrow title="Settings">
      <SettingsPanel outlets={outlets} subscription={mine} disputes={disputes} />
    </Page>
  );
}
