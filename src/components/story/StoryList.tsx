import Link from "next/link";
import { BiasBar, SideKey } from "@/components/story/BiasBar";
import { Gem } from "@/components/story/Gem";
import { sideCounts } from "@/lib/bias";
import { timeAgo } from "@/lib/format";
import type { StoryCard } from "@/lib/types";

export const blindspotText = (side: "left" | "right") => `Little covered on the ${side}`;

function StoryMeta({ story }: { story: StoryCard }) {
  return (
    <p className="text-sm text-muted-foreground">
      Updated {timeAgo(story.lastUpdatedAt)}
      {story.blindspotSide && (
        <span className="font-semibold text-foreground">
          {" "}
          · {blindspotText(story.blindspotSide)}
        </span>
      )}
    </p>
  );
}

const names = (story: StoryCard) => {
  const shown = story.sourceNames;
  const rest = story.outletCount - shown.length;
  return shown.join(", ") + (rest > 0 ? ` and ${rest} more` : "");
};

export function LeadStory({ story }: { story: StoryCard }) {
  return (
    <article className="relative grid items-center gap-8 border-b py-8 sm:grid-cols-[1fr_15rem] lg:grid-cols-[1fr_20rem]">
      <div>
        <h2 className="text-3xl font-semibold leading-[1.08] sm:text-4xl lg:text-5xl">
          <Link
            href={`/story/${story.slug}`}
            className="decoration-2 underline-offset-4 after:absolute after:inset-0 hover:underline"
          >
            {story.title}
          </Link>
        </h2>
        <div className="mb-6 mt-4">
          <p className="mb-1">{names(story)}</p>
          <StoryMeta story={story} />
        </div>
        <SideKey spread={story.biasSpread} />
      </div>
      <Gem
        spread={story.biasSpread}
        quiet={story.blindspotSide}
        className="w-full max-w-60 stroke-card lg:max-w-none"
      />
    </article>
  );
}

export function StoryRow({ story }: { story: StoryCard }) {
  return (
    <article className="relative grid grid-cols-[3.25rem_1fr] gap-x-4 gap-y-3 py-5 lg:grid-cols-[5rem_1fr_20rem] lg:items-center lg:gap-x-8">
      <p className="tabular-nums">
        <span className="block text-3xl font-semibold leading-none tracking-tight">
          {story.outletCount}
        </span>
        <span className="text-xs text-muted-foreground">outlets</span>
      </p>
      <div>
        <h3 className="text-xl font-semibold leading-snug lg:text-2xl lg:leading-snug">
          <Link
            href={`/story/${story.slug}`}
            className="underline-offset-4 after:absolute after:inset-0 hover:underline"
          >
            {story.title}
          </Link>
        </h3>
        <div className="mt-1">
          <StoryMeta story={story} />
        </div>
      </div>
      <div className="col-start-2 lg:col-start-3">
        <BiasBar spread={story.biasSpread} />
      </div>
    </article>
  );
}

export function StoryList({ stories }: { stories: StoryCard[] }) {
  return (
    <ul className="divide-y">
      {stories.map((s) => (
        <li key={s.id}>
          <StoryRow story={s} />
        </li>
      ))}
    </ul>
  );
}

/** Stories one side is quiet on, each with its gem half empty. */
export function BlindspotList({ stories }: { stories: StoryCard[] }) {
  return (
    <ul className="grid gap-x-12 gap-y-8 md:grid-cols-2">
      {stories.map((s) => {
        const { left, center, right } = sideCounts(s.biasSpread);
        return (
          <li key={s.id} className="relative grid grid-cols-[6.5rem_1fr] items-center gap-5">
            <Gem spread={s.biasSpread} quiet={s.blindspotSide} className="w-full" />
            <div>
              <h3 className="text-lg font-semibold leading-snug">
                <Link
                  href={`/story/${s.slug}`}
                  className="underline-offset-4 after:absolute after:inset-0 hover:underline"
                >
                  {s.title}
                </Link>
              </h3>
              <p className="mt-1.5 text-sm">
                {s.blindspotSide && blindspotText(s.blindspotSide)}
                <span className="block tabular-nums text-muted-foreground">
                  {left} left, {center} center, {right} right
                </span>
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
