import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/layout/Page";
import { FACETS } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Methodology",
  description: "How Facets rates outlets, groups stories, finds blindspots and uses AI.",
  alternates: { canonical: "/methodology" },
};

export default function MethodologyPage() {
  return (
    <Page narrow title="Methodology" intro="How Facets works, and where it can go wrong.">
      <div className="prose prose-facets max-w-none dark:prose-invert">
        <h2>Where stories come from</h2>
        <p>
          Every 30 minutes we read the public RSS feeds of the{" "}
          <Link href="/sources">outlets we track</Link>. We store each article&apos;s headline,
          link, publication time and up to 150 characters of its feed summary.
        </p>
        <h2>How stories are grouped</h2>
        <p>
          Articles are grouped when their headlines share enough distinctive words, such as names
          and places. Common headline words count for little. A story appears on Facets once two
          outlets have covered it. Grouping is automatic, so now and then an article lands in the
          wrong story or one event is split in two.
        </p>
        <h2>Bias ratings</h2>
        <p>
          Each outlet has one rating on a seven-step scale from far left to far right. A rating
          describes the outlet&apos;s usual editorial leaning, judged against the politics of its
          own country. It says nothing about whether a particular article is accurate or fair.
        </p>
        <p>
          The ratings are our own editorial judgement. They are not copied from or endorsed by any
          ratings company, and they will not suit everyone. You can{" "}
          <Link href="/settings#dispute">challenge any of them</Link>. The full list is in{" "}
          <a href={FACETS.repo}>the public repository</a>.
        </p>
        <h2>Factuality ratings</h2>
        <p>
          This is a broad judgement of an outlet&apos;s record on accuracy, corrections and
          separating news from opinion, from very low to very high.
        </p>
        <h2 id="blindspots">Blindspots</h2>
        <p>A story is a blindspot for one side when all of these are true:</p>
        <ul>
          <li>at least four rated outlets have covered it;</li>
          <li>at least three of them lean the other way;</li>
          <li>fewer than three lean this way, and their share is far smaller;</li>
          <li>
            we track enough outlets on the quiet side, in the countries covering the story, to
            expect them to report it; and
          </li>
          <li>no more than about a third of the outlets have low factuality.</li>
        </ul>
        <p>
          A blindspot means the outlets we track have not run the story in their feeds. It does not
          prove that nobody on that side reported it, or that anyone hid it.
        </p>
        <h2>What AI does here</h2>
        <p>
          AI never sets ratings, groups stories or picks blindspots. It is used in two places, only
          when a reader asks: to summarise how headlines differ between sides, and to fact-check a
          claim against search results. Fact-check verdicts can only cite pages that the search
          returned. Both can be wrong.
        </p>
      </div>
    </Page>
  );
}
