import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { Page } from "@/components/layout/Page";
import { OutletDirectory } from "@/components/OutletDirectory";
import { getDb } from "@/db/client";
import { getOutlets } from "@/lib/stories";
import { followedOutlets } from "@/server/follows";

// Rendered on request, so a build does not need the database.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sources",
  description: "Every outlet Facets tracks, with its bias, factuality and ownership rating.",
  alternates: { canonical: "/sources" },
};

export default async function SourcesPage() {
  const { userId } = await auth();
  const [outlets, followedIds] = await Promise.all([
    getOutlets(),
    userId ? followedOutlets(getDb(), userId) : [],
  ]);
  return (
    <Page
      title="Sources"
      intro={
        <>
          Every outlet we track and how we rate it. Ratings are our own judgement, and{" "}
          <Link href="/settings#dispute" className="link">
            you can challenge them
          </Link>
          .
        </>
      }
    >
      <OutletDirectory outlets={outlets} followedIds={followedIds} />
    </Page>
  );
}
