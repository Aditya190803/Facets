import type { ReactNode } from "react";
import { GemBackdrop } from "@/components/story/Gem";
import { cn } from "@/lib/utils";

/** Width and side padding shared by the header, every page and the footer. */
export const FRAME = "mx-auto max-w-site px-4 sm:px-6 lg:px-12";

/** Standard page frame: width, padding, and the one h1. */
export function Page({
  title,
  intro,
  narrow = false,
  children,
}: {
  title: string;
  intro?: ReactNode;
  narrow?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <GemBackdrop />
      <div className={cn(FRAME, "relative pb-24 pt-10 sm:pt-16")}>
        <div className={cn(narrow && "max-w-3xl")}>
          <h1 className="max-w-4xl text-4xl font-semibold leading-none sm:text-6xl">{title}</h1>
          {intro && <div className="mt-5 max-w-2xl text-lg text-muted-foreground">{intro}</div>}
          <div className="mt-10">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border-y py-12">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {children && <div className="mt-2 max-w-prose text-muted-foreground">{children}</div>}
    </div>
  );
}
