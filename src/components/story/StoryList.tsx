import Link from "next/link";
import { BiasBar } from "@/components/story/BiasBar";
import { plural, timeAgo } from "@/lib/format";
import type { StoryCard } from "@/lib/types";

export const blindspotText = (side: "left" | "right") => `Little covered on the ${side}`;

export function StoryMeta({ story }: { story: StoryCard }) {
  return (
    <p className="text-sm text-muted-foreground">
      {plural(story.outletCount, "outlet")}, updated {timeAgo(story.lastUpdatedAt)}
      {story.blindspotSide && (
        <span className="font-medium text-primary"> · {blindspotText(story.blindspotSide)}</span>
      )}
    </p>
  );
}

const names = (story: StoryCard) => {
  const shown = story.sources.slice(0, 4).map((s) => s.name);
  const rest = story.outletCount - shown.length;
  return shown.join(", ") + (rest > 0 ? ` and ${rest} more` : "");
};

export function LeadStory({ story }: { story: StoryCard }) {
  return (
    <article className="relative border-b pb-8">
      <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
        <Link
          href={`/story/${story.slug}`}
          className="decoration-primary/50 decoration-2 underline-offset-4 after:absolute after:inset-0 hover:underline"
        >
          {story.title}
        </Link>
      </h2>
      <div className="mb-5 mt-3">
        <StoryMeta story={story} />
        <p className="mt-1 text-sm text-muted-foreground">{names(story)}</p>
      </div>
      <BiasBar spread={story.biasSpread} large />
    </article>
  );
}

export function StoryRow({ story }: { story: StoryCard }) {
  return (
    <article className="relative grid gap-3 py-5 sm:grid-cols-[1fr_11rem] sm:gap-8">
      <div>
        <h3 className="font-display text-xl font-semibold leading-snug">
          <Link
            href={`/story/${story.slug}`}
            className="decoration-primary/50 underline-offset-4 after:absolute after:inset-0 hover:underline"
          >
            {story.title}
          </Link>
        </h3>
        <div className="mt-1.5">
          <StoryMeta story={story} />
        </div>
      </div>
      <div className="sm:pt-2">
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
