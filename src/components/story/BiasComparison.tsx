"use client";

import { useState } from "react";
import Link from "next/link";
import { useAction, useConvexAuth } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { ErrorText } from "@/components/ErrorText";
import { Button } from "@/components/ui/button";
import { useTask } from "@/lib/useTask";

/** AI summary of how framing differs. The first signed-in reader to ask creates it for all. */
export function BiasComparison({ slug, initial }: { slug: string; initial: string | null }) {
  const [summary, setSummary] = useState(initial);
  const { isLoading, isAuthenticated } = useConvexAuth();
  const generate = useAction(api.storyCompare.generate);
  const { busy, error, run } = useTask();

  return (
    <section aria-labelledby="framing" className="rounded-md border bg-card p-5">
      <h2 id="framing" className="font-semibold">
        How the framing differs
      </h2>
      {summary ? (
        <>
          <p className="mt-2 whitespace-pre-line leading-relaxed">{summary}</p>
          <p className="mt-3 text-xs text-muted-foreground">
            Written by AI from the headlines alone. It can be wrong; check the articles.
          </p>
        </>
      ) : (
        <div className="mt-2 space-y-3">
          <p className="text-sm text-muted-foreground">
            Get a short AI summary of how left and right outlets word this story.
          </p>
          {isAuthenticated ? (
            <Button
              size="sm"
              disabled={busy}
              onClick={async () => {
                const text = await run(() => generate({ slug }));
                if (text) setSummary(text);
              }}
            >
              {busy ? "Comparing headlines…" : "Compare framing"}
            </Button>
          ) : (
            !isLoading && (
              <Link
                className="link text-sm"
                href={`/sign-in?redirect_url=${encodeURIComponent(`/story/${slug}`)}`}
              >
                Sign in to compare
              </Link>
            )
          )}
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </section>
  );
}
