import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/layout/Page";
import { FACETS } from "@/lib/brand";

export const metadata: Metadata = {
  title: "About",
  description: "Facets is a free, open-source way to compare how the press covers a story.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <Page narrow title="About Facets">
      <div className="prose prose-facets max-w-none dark:prose-invert">
        <p>
          Facets groups reports of the same event from outlets across the political spectrum, so you
          can see who is covering a story, how each side words it, and who is leaving it out.
        </p>
        <h2>Free, for everyone</h2>
        <p>
          There are no paid plans, ads or trackers, and you can read everything without an account.
          AI features have a daily limit per person because each request costs money to run.
        </p>
        <h2>Open source</h2>
        <p>
          The code, the outlet list and every rating are public under the Apache 2.0 license. You
          can check how a rating was set, suggest a change, or run your own copy.{" "}
          <a href={FACETS.repo}>See the source code</a>.
        </p>
        <h2>What we do not do</h2>
        <p>
          We do not republish articles. Facets shows a headline and a short excerpt, and links to
          the publisher. We also do not tell you which side is right.{" "}
          <Link href="/methodology">Our methodology</Link> explains the ratings and their limits.
        </p>
      </div>
    </Page>
  );
}
