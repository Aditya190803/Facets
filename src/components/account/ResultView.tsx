"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { ErrorText } from "@/components/ErrorText";
import { ShareButton } from "@/components/ShareButton";
import { Loading } from "@/components/account/Following";
import { EmptyState, Page } from "@/components/layout/Page";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/format";
import { useTask } from "@/lib/useTask";
import { verdictOf } from "@/lib/verdict";
import { cn } from "@/lib/utils";

export function ResultView({ slug }: { slug: string }) {
  const router = useRouter();
  const { isLoading } = useConvexAuth();
  const result = useQuery(api.verifications.getBySlug, isLoading ? "skip" : { slug });
  const remove = useMutation(api.verifications.remove);
  const { busy, error, run } = useTask();

  if (result === undefined) {
    return (
      <Page narrow title="Fact-check">
        <Loading />
      </Page>
    );
  }
  if (result === null) {
    return (
      <Page narrow title="Fact-check">
        <EmptyState title="This result is not available">
          It may have been deleted, or it is private to another account.{" "}
          <Link href="/verify" className="link">
            Check a claim
          </Link>
        </EmptyState>
      </Page>
    );
  }

  const verdict = verdictOf(result.veracity);
  return (
    <Page narrow title={result.claim} intro={`Checked ${timeAgo(result.createdAt)}`}>
      <div className="border-y py-6">
        <p className={cn("font-display text-3xl font-semibold", verdict.className)}>
          {verdict.label}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          The model reports {result.confidence}% confidence.
        </p>
        <p className="mt-4 leading-relaxed">{result.explanation}</p>
        {result.correctedInfo && (
          <p className="mt-4 leading-relaxed">
            <strong>What the coverage says:</strong> {result.correctedInfo}
          </p>
        )}
      </div>

      <section aria-labelledby="sources" className="mt-8">
        <h2 id="sources" className="font-display text-2xl font-semibold">
          Sources
        </h2>
        {result.sources.length ? (
          <ul className="mt-3 space-y-3">
            {result.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="link">
                  {s.name}
                </a>
                <span className="ml-2 text-sm text-muted-foreground">
                  {new URL(s.url).hostname}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted-foreground">
            The model cited no sources, so treat this verdict with caution.
          </p>
        )}
        {result.articleUrl && (
          <p className="mt-4 text-sm">
            Checked article:{" "}
            <a
              href={result.articleUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="link break-all"
            >
              {result.articleUrl}
            </a>
          </p>
        )}
      </section>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <ShareButton title={result.claim} />
        <Button size="sm" variant="outline" asChild>
          <Link href="/verify">Check another</Link>
        </Button>
        {result.isMine && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              if (!confirm("Delete this fact-check? Its link will stop working.")) return;
              await run(async () => {
                await remove({ id: result.id });
                router.push("/history");
              });
            }}
          >
            Delete
          </Button>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
      <p className="mt-8 border-t pt-4 text-sm text-muted-foreground">
        Written by AI from the sources above. It can be wrong, and it is not professional
        fact-checking. Anyone with this link can read it.
      </p>
    </Page>
  );
}
