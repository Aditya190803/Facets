"use client";

import Link from "next/link";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Loading } from "@/components/account/Following";
import { EmptyState } from "@/components/layout/Page";
import { timeAgo } from "@/lib/format";
import { verdictOf } from "@/lib/verdict";

export function HistoryList() {
  const { isAuthenticated } = useConvexAuth();
  const rows = useQuery(api.verifications.listMine, isAuthenticated ? { limit: 200 } : "skip");
  if (!rows) return <Loading />;
  if (!rows.length) {
    return (
      <EmptyState title="No fact-checks yet">
        <Link href="/verify" className="link">
          Check your first claim
        </Link>
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y border-y">
      {rows.map((r) => (
        <li key={r.id} className="py-4">
          <Link
            href={`/result/${r.slug}`}
            className="font-display text-lg font-semibold leading-snug underline-offset-4 hover:underline"
          >
            {r.claim}
          </Link>
          <p className="mt-1 text-sm text-muted-foreground">
            <span className={verdictOf(r.veracity).className}>{verdictOf(r.veracity).label}</span>,{" "}
            {timeAgo(r.createdAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}
