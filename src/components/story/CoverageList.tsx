"use client";

import { useState } from "react";
import { ArticleLink } from "@/components/story/ArticleLink";
import { BiasDot } from "@/components/story/BiasBar";
import { tabClass } from "@/components/ui/tab";
import { factualityLabel, sideOf, type Side } from "@/lib/bias";

export type CoverageArticle = {
  id: number;
  title: string;
  summary: string | null;
  url: string;
  /** Formatted on the server so both renders agree. */
  when: string;
  outlet: { id: string; name: string; biasLabel: string; factuality: string };
};

const SIDES: { id: Side | null; label: string }[] = [
  { id: null, label: "All" },
  { id: "left", label: "Left" },
  { id: "center", label: "Center" },
  { id: "right", label: "Right" },
];

export function CoverageList({ articles }: { articles: CoverageArticle[] }) {
  const [side, setSide] = useState<Side | null>(null);
  const matching = (s: Side | null) =>
    s ? articles.filter((a) => sideOf(a.outlet.biasLabel) === s) : articles;
  const shown = matching(side);

  return (
    <div>
      <div
        role="group"
        aria-label="Filter by side"
        className="flex gap-6 overflow-x-auto border-b tabular-nums"
      >
        {SIDES.map((s) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={side === s.id}
            onClick={() => setSide(s.id)}
            className={tabClass(side === s.id)}
          >
            {s.label} {matching(s.id).length}
          </button>
        ))}
      </div>
      {shown.length ? (
        <ul className="divide-y">
          {shown.map((a) => (
            <li key={a.id} className="py-5">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{a.outlet.name}</span>
                <BiasDot label={a.outlet.biasLabel} />
                <span>Factuality: {factualityLabel(a.outlet.factuality).toLowerCase()}</span>
                <span>{a.when}</span>
              </p>
              <h3 className="mt-1.5 text-xl font-semibold leading-snug">
                <ArticleLink
                  url={a.url}
                  outletId={a.outlet.id}
                  bias={a.outlet.biasLabel}
                  className="underline-offset-4 hover:underline"
                >
                  {a.title}
                </ArticleLink>
              </h3>
              {a.summary && <p className="mt-1 text-sm text-muted-foreground">{a.summary}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 border-y py-8 text-muted-foreground">
          None of the outlets we track on this side have covered this story yet.
        </p>
      )}
    </div>
  );
}
