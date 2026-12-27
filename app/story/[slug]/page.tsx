import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ShareButton } from "@/components/ShareButton";
import { ArticleLink } from "@/components/story/ArticleLink";
import { BiasBar } from "@/components/story/BiasBar";
import { BiasComparison } from "@/components/story/BiasComparison";
import { CoverageList } from "@/components/story/CoverageList";
import { blindspotText } from "@/components/story/StoryList";
import {
  countryLabel,
  factualityLabel,
  ownershipLabel,
  sideCounts,
  sideOf,
  type Side,
} from "@/lib/bias";
import { plural, timeAgo } from "@/lib/format";
import { getStory } from "@/lib/stories";
import type { Story } from "@/lib/types";

/** Comparing framing waits for an AI model. */
export const maxDuration = 90;

type Props = { params: Promise<{ slug: string }> };

async function loadStory(params: Props["params"]): Promise<Story> {
  const { slug } = await params;
  const story = await getStory(decodeURIComponent(slug));
  if (!story) notFound();
  // Merged stories keep their old links working.
  if (story.slug !== decodeURIComponent(slug)) permanentRedirect(`/story/${story.slug}`);
  return story;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const story = await loadStory(params);
  const { left, center, right } = sideCounts(story.biasSpread);
  const description = `${plural(story.outletCount, "outlet")} on this story: ${left} left, ${center} center, ${right} right. Compare how each side reports it.`;
  const url = `/story/${story.slug}`;
  return {
    title: story.title,
    description,
    alternates: { canonical: url },
    openGraph: { title: story.title, description, url, type: "article" },
    // One-outlet pages add nothing over the original article.
    robots: story.outletCount < 2 ? { index: false } : undefined,
  };
}

const SIDES: { id: Side; label: string }[] = [
  { id: "left", label: "From the left" },
  { id: "center", label: "From the center" },
  { id: "right", label: "From the right" },
];

/** The newest headline from each side, next to each other. */
function SideBySide({ articles }: { articles: Story["articles"] }) {
  return (
    <section
      aria-label="One headline from each side"
      className="grid gap-px border-y bg-border md:grid-cols-3"
    >
      {SIDES.map(({ id, label }) => {
        const pick = articles.find((a) => sideOf(a.outlet.biasLabel) === id);
        return (
          <div key={id} className="bg-background py-5 md:px-5 md:first:pl-0 md:last:pr-0">
            <h2 className="text-sm font-semibold text-muted-foreground">{label}</h2>
            {pick ? (
              <>
                <ArticleLink
                  url={pick.url}
                  outletId={pick.outlet.id}
                  bias={pick.outlet.biasLabel}
                  className="mt-2 block font-display text-lg font-semibold leading-snug decoration-primary/50 underline-offset-4 hover:underline"
                >
                  {pick.title}
                </ArticleLink>
                <p className="mt-2 text-sm text-muted-foreground">{pick.outlet.name}</p>
              </>
            ) : (
              <p className="mt-2 text-muted-foreground">No coverage found yet.</p>
            )}
          </div>
        );
      })}
    </section>
  );
}

function Breakdown({ title, labels }: { title: string; labels: string[] }) {
  const counts = new Map<string, number>();
  for (const l of labels) counts.set(l, (counts.get(l) ?? 0) + 1);
  return (
    <div className="border-t py-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <dl className="mt-2 space-y-1 text-sm">
        {[...counts]
          .sort((a, b) => b[1] - a[1])
          .map(([label, n]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular-nums">{n}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

export default async function StoryPage({ params }: Props) {
  const story = await loadStory(params);
  const outlets = [...new Map(story.articles.map((a) => [a.outlet.id, a.outlet])).values()];
  const { left, right } = sideCounts(story.biasSpread);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <header className="max-w-4xl">
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
          {story.title}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <p className="text-sm text-muted-foreground">
            {plural(story.articleCount, "article")} from {plural(story.outletCount, "outlet")}.
            First seen {timeAgo(story.firstSeenAt)}, updated {timeAgo(story.lastUpdatedAt)}.
          </p>
          <ShareButton title={story.title} />
        </div>
      </header>

      <div className="mt-8">
        <BiasBar spread={story.biasSpread} large />
        {story.blindspotSide && (
          <p className="mt-4">
            <strong className="text-primary">{blindspotText(story.blindspotSide)}.</strong>{" "}
            {story.blindspotReason}.{" "}
            <Link href="/methodology#blindspots" className="link">
              How we decide
            </Link>
          </p>
        )}
      </div>

      <div className="mt-8">
        <SideBySide articles={story.articles} />
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_18rem]">
        <section aria-labelledby="coverage" className="min-w-0">
          <h2 id="coverage" className="mb-4 font-display text-2xl font-semibold">
            All coverage
          </h2>
          <CoverageList
            articles={story.articles.map((a) => ({
              id: a.id,
              title: a.title,
              summary: a.summary,
              url: a.url,
              when: timeAgo(a.publishedAt),
              outlet: a.outlet,
            }))}
          />
        </section>
        <aside className="space-y-8">
          {(story.biasComparison || (left > 0 && right > 0)) && (
            <BiasComparison slug={story.slug} initial={story.biasComparison} />
          )}
          <section aria-labelledby="who">
            <h2 id="who" className="mb-3 font-semibold">
              Who is covering it
            </h2>
            <Breakdown
              title="Factuality"
              labels={outlets.map((o) => factualityLabel(o.factuality))}
            />
            <Breakdown title="Ownership" labels={outlets.map((o) => ownershipLabel(o.ownership))} />
            <Breakdown title="Country" labels={outlets.map((o) => countryLabel(o.country))} />
          </section>
          {story.related.length > 0 && (
            <section aria-labelledby="related">
              <h2 id="related" className="border-b-2 border-foreground pb-2 font-semibold">
                Related stories
              </h2>
              <ul className="divide-y">
                {story.related.map((r) => (
                  <li key={r.slug} className="py-3">
                    <Link
                      href={`/story/${r.slug}`}
                      className="font-display font-semibold leading-snug underline-offset-4 hover:underline"
                    >
                      {r.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
