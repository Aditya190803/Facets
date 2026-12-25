import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/layout/Page";
import { OutletDirectory } from "@/components/OutletDirectory";
import { getOutlets } from "@/lib/stories";

// Rendered on request, so a build does not need the database.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sources",
  description: "Every outlet Facets tracks, with its bias, factuality and ownership rating.",
  alternates: { canonical: "/sources" },
};

export default async function SourcesPage() {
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
      <OutletDirectory outlets={await getOutlets()} />
    </Page>
  );
}
