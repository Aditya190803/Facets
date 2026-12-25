"use client";

import type { ReactNode } from "react";
import { recordRead } from "@/lib/readingLog";

/** Link to a publisher, noted in this browser's reading log. */
export function ArticleLink({
  url,
  outletId,
  bias,
  className,
  children,
}: {
  url: string;
  outletId: string;
  bias: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={() => recordRead(outletId, bias)}
      onAuxClick={(e) => e.button === 1 && recordRead(outletId, bias)}
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
