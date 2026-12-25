"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { BiasBar } from "@/components/story/BiasBar";
import { sideCounts, type BiasSpread } from "@/lib/bias";
import { plural } from "@/lib/format";
import { clearReadingLog, readingLog } from "@/lib/readingLog";

/** A plain observation about the mix, or null while there is too little to go on. */
export function mixNote(spread: BiasSpread): string | null {
  const { left, right, rated } = sideCounts(spread);
  if (rated < 5) return null;
  if (left / rated >= 0.6)
    return "Most of what you open leans left. Try the right-leaning coverage of a story you know.";
  if (right / rated >= 0.6)
    return "Most of what you open leans right. Try the left-leaning coverage of a story you know.";
  return "You open articles from a fair mix of outlets.";
}

export function ReadingMix() {
  const [spread, setSpread] = useState<BiasSpread | null>(null);
  useEffect(() => {
    const counts: BiasSpread = {};
    for (const { bias } of readingLog()) counts[bias] = (counts[bias] ?? 0) + 1;
    setSpread(counts);
  }, []);

  const total = Object.values(spread ?? {}).reduce((a, b) => a + b, 0);
  return (
    <section aria-labelledby="mix">
      <h2 id="mix" className="font-display text-2xl font-semibold">
        Your reading mix
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Articles you open from Facets, counted in this browser only.
      </p>
      <div className="mt-4 min-h-16">
        {spread && total === 0 && <p>Open a few articles and your mix will show up here.</p>}
        {spread && total > 0 && (
          <div className="space-y-3">
            <BiasBar spread={spread} large />
            <p className="text-sm">
              {plural(total, "article")} opened. {mixNote(spread)}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                clearReadingLog();
                setSpread({});
              }}
            >
              Clear reading history
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
