import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Page } from "@/components/layout/Page";
import { BlindspotList } from "@/components/story/StoryList";
import { tabClass } from "@/components/ui/tab";
import { getBlindspots } from "@/lib/stories";

export const metadata: Metadata = {
  title: "Blindspots",
  description: "Stories covered heavily by one side of the press and barely by the other.",
  alternates: { canonical: "/blindspot" },
};

const TABS = [
  { side: undefined, label: "All", href: "/blindspot" },
  { side: "left", label: "Missed by the left", href: "/blindspot?side=left" },
  { side: "right", label: "Missed by the right", href: "/blindspot?side=right" },
] as const;

export default async function BlindspotPage({
  searchParams,
}: {
  searchParams: Promise<{ side?: string | string[] }>;
}) {
  const { side: raw } = await searchParams;
  const side = raw === "left" || raw === "right" ? raw : undefined;
  const stories = await getBlindspots(side, 40);
  return (
    <Page
      title="Blindspots"
      intro={
        <>
          Stories one side of the press covers heavily and the other barely touches. Dashed facets
          mark the quiet side.{" "}
          <Link href="/methodology#blindspots" className="link">
            How we decide
          </Link>
        </>
      }
    >
      <nav aria-label="Side" className="mb-10 flex gap-6 overflow-x-auto border-b">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={side === t.side ? "true" : undefined}
            className={tabClass(side === t.side)}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {stories.length ? (
        <BlindspotList stories={stories} />
      ) : (
        <EmptyState title="No blindspots right now">
          Coverage of recent stories is reasonably even across the outlets we track.
        </EmptyState>
      )}
    </Page>
  );
}
