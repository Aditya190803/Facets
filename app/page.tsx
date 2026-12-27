import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, FRAME, Page } from "@/components/layout/Page";
import { SideKey } from "@/components/story/BiasBar";
import { FeedControls } from "@/components/story/FeedControls";
import { Gem } from "@/components/story/Gem";
import { BlindspotList, LeadStory, StoryList } from "@/components/story/StoryList";
import { Button } from "@/components/ui/button";
import { ArrowRightIcon } from "@/components/ui/icons";
import { TOPICS } from "@/core/topics";
import { FACETS } from "@/lib/brand";
import { plural } from "@/lib/format";
import { getBlindspots, getOutlets, getStories, searchStories } from "@/lib/stories";
import type { StoryCard } from "@/lib/types";
import { cn } from "@/lib/utils";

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

/** Stories above the blindspots. */
const FIRST_ROWS = 8;

/** Long headlines get smaller type, so they stay inside the table of the stone. */
const cutSize = (title: string) =>
  title.length > 90
    ? "lg:text-[1.2em]"
    : title.length > 60
      ? "lg:text-[1.45em]"
      : "lg:text-[1.7em]";

/** What Facets is, with the lead story cut into the stone beside it. */
function Hero({ lead, outletCount }: { lead: StoryCard | undefined; outletCount: number }) {
  return (
    <div className={cn(FRAME, "relative")}>
      <div className="lg:flex lg:min-h-[45.5vw] lg:max-w-[46%] lg:flex-col lg:justify-center lg:pb-10 xl:min-h-[min(45.5vw,41rem)]">
        <h1 className="pt-10 text-5xl font-semibold leading-[0.96] sm:text-7xl lg:pt-0 lg:text-[clamp(3.5rem,6vw,5.5rem)]">
          {FACETS.tagline}.
        </h1>
        <p className="mt-6 max-w-[25em] text-lg text-muted-foreground lg:text-xl">
          Facets groups what {outletCount} outlets publish on the same event, so you can compare
          them and spot who stayed silent.{" "}
          <Link href="/methodology" className="link">
            How it works
          </Link>
        </p>
        <div className="mt-8">
          <Button size="lg" asChild>
            <a href="#stories">
              Open today&apos;s stories <ArrowRightIcon />
            </a>
          </Button>
        </div>
      </div>
      <article className="relative pb-10 pt-6 lg:static lg:p-0">
        <div className="relative mx-auto max-w-lg lg:absolute lg:-right-20 lg:-top-[5.5rem] lg:mx-0 lg:max-w-none">
          <div className="lg:stone relative">
            <Gem
              spread={lead?.biasSpread ?? {}}
              quiet={lead?.blindspotSide}
              halo
              className="w-full"
            />
            {lead && (
              <div className="lg:absolute lg:left-1/2 lg:top-1/2 lg:w-[17em] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:text-center">
                <h2 className={cn("text-2xl font-semibold leading-[1.12]", cutSize(lead.title))}>
                  <Link href={`/story/${lead.slug}`} className="underline-offset-4 hover:underline">
                    {lead.title}
                  </Link>
                </h2>
                <p className="mt-2 text-muted-foreground lg:text-[1em]">
                  {plural(lead.outletCount, "outlet")}, one facet each
                </p>
              </div>
            )}
          </div>
        </div>
        {lead && <SideKey spread={lead.biasSpread} className="mt-4 lg:absolute lg:bottom-8" />}
      </article>
    </div>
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
  const filtered = topic || country || sort;
  const heading =
    TOPICS.find((t) => t.id === topic)?.label ?? (sort ? "Latest stories" : "All stories");

  const list = (
    <>
      <FeedControls filters={filters} countries={countries} />
      {filtered && lead && <LeadStory story={lead} />}
      {lead ? (
        <StoryList stories={rest.slice(0, FIRST_ROWS)} />
      ) : (
        <div className="py-10">
          <EmptyState title="No stories here yet">
            Nothing recent matches these filters.{" "}
            <Link href="/" className="link">
              See all stories
            </Link>
          </EmptyState>
        </div>
      )}
    </>
  );

  return (
    <>
      {filtered ? (
        <Page title={heading}>{list}</Page>
      ) : (
        <>
          <Hero lead={lead} outletCount={outlets.length} />
          <section
            id="stories"
            aria-label="Stories"
            className="relative scroll-mt-4 border-t border-foreground bg-card"
          >
            <div className={cn(FRAME, "pb-8 pt-4")}>{list}</div>
          </section>
        </>
      )}
      {blindspots.length > 0 && (
        <section
          aria-labelledby="blindspots-title"
          className="relative border-t border-foreground bg-background"
        >
          <div className={cn(FRAME, "grid gap-10 py-14 lg:grid-cols-[17rem_1fr] lg:gap-16")}>
            <div>
              <h2 id="blindspots-title" className="text-4xl font-semibold leading-none">
                Blindspots
              </h2>
              <p className="mb-5 mt-4 text-muted-foreground">
                One side covers these stories and the other barely touches them. Dashed facets mark
                the quiet side.
              </p>
              <Link href="/blindspot" className="link">
                All blindspots
              </Link>
            </div>
            <BlindspotList stories={blindspots} />
          </div>
        </section>
      )}
      {rest.length > FIRST_ROWS && (
        <section aria-label="More stories" className="relative border-t border-foreground bg-card">
          <div className={cn(FRAME, "py-8")}>
            <StoryList stories={rest.slice(FIRST_ROWS)} />
          </div>
        </section>
      )}
    </>
  );
}
