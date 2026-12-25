import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Page } from "@/components/layout/Page";
import { FeedControls } from "@/components/story/FeedControls";
import { blindspotText, LeadStory, StoryList } from "@/components/story/StoryList";
import { plural } from "@/lib/format";
import { getBlindspots, getOutlets, getStories, searchStories } from "@/lib/stories";
import { TOPICS } from "../convex/lib/topics";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim();

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = first((await searchParams).q);
  if (q) return { title: `Search: ${q.slice(0, 60)}`, robots: { index: false } };
  return { alternates: { canonical: "/" } };
}

async function SearchResults({ q }: { q: string }) {
  const stories = await searchStories(q);
  return (
    <Page title={`Results for “${q}”`} intro={plural(stories.length, "story", "stories")}>
      {stories.length ? (
        <StoryList stories={stories} />
      ) : (
        <EmptyState title="No stories match">
          Try fewer or broader words. Search covers stories reported by two or more outlets we
          track.
        </EmptyState>
      )}
    </Page>
  );
}

export default async function HomePage({ searchParams }: Props) {
  const params = await searchParams;
  const q = first(params.q)?.slice(0, 200);
  if (q) return <SearchResults q={q} />;

  const topic = TOPICS.find((t) => t.id === first(params.topic))?.id;
  const sort = first(params.sort) === "latest" ? "latest" : undefined;
  const outlets = await getOutlets();
  const countries = [...new Set(outlets.flatMap((o) => (o.country ? [o.country] : [])))].sort();
  const country = countries.find((c) => c === first(params.country));
  const filters = { topic, country, sort } as const;
  const [stories, blindspots] = await Promise.all([
    getStories(filters, 40),
    getBlindspots(undefined, 6),
  ]);
  const [lead, ...rest] = stories;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
      <h1 className="font-display text-lg font-semibold">
        Many sides. One story.{" "}
        <span className="font-sans text-base font-normal text-muted-foreground">
          See who is covering what, and who is not.{" "}
          <Link href="/methodology" className="link">
            How it works
          </Link>
        </span>
      </h1>
      <div className="mt-6">
        <FeedControls filters={filters} countries={countries} />
      </div>
      <div className="mt-8 grid gap-12 lg:grid-cols-[1fr_18rem]">
        <section aria-label="Stories" className="min-w-0">
          {lead ? (
            <>
              <LeadStory story={lead} />
              <StoryList stories={rest} />
            </>
          ) : (
            <EmptyState title="No stories here yet">
              Nothing recent matches these filters.{" "}
              <Link href="/" className="link">
                See all stories
              </Link>
            </EmptyState>
          )}
        </section>
        {blindspots.length > 0 && (
          <aside aria-labelledby="blindspots-title">
            <h2 id="blindspots-title" className="border-b-2 border-foreground pb-2 font-semibold">
              Blindspots
            </h2>
            <ul className="divide-y">
              {blindspots.map((s) => (
                <li key={s.id} className="py-4">
                  <p className="text-xs font-medium text-primary">
                    {s.blindspotSide && blindspotText(s.blindspotSide)}
                  </p>
                  <Link
                    href={`/story/${s.slug}`}
                    className="mt-1 block font-display font-semibold leading-snug underline-offset-4 hover:underline"
                  >
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/blindspot" className="link text-sm">
              All blindspots
            </Link>
          </aside>
        )}
      </div>
    </div>
  );
}
