import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Page } from "@/components/layout/Page";
import { StoryList } from "@/components/story/StoryList";
import { getBlindspots } from "@/lib/stories";
import { cn } from "@/lib/utils";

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
          Stories one side of the press covers heavily and the other barely touches.{" "}
          <Link href="/methodology#blindspots" className="link">
            How we decide
          </Link>
        </>
      }
    >
      <nav aria-label="Side" className="flex gap-1 overflow-x-auto border-b pb-4 text-sm">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={side === t.side ? "true" : undefined}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-1.5 -outline-offset-2",
              side === t.side
                ? "bg-foreground font-medium text-background"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {stories.length ? (
        <StoryList stories={stories} />
      ) : (
        <div className="mt-8">
          <EmptyState title="No blindspots right now">
            Coverage of recent stories is reasonably even across the outlets we track.
          </EmptyState>
        </div>
      )}
    </Page>
  );
}
