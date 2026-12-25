import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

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
    <div className={cn("mx-auto px-4 pt-10 sm:px-6", narrow ? "max-w-3xl" : "max-w-6xl")}>
      <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      {intro && <div className="mt-3 max-w-2xl text-muted-foreground">{intro}</div>}
      <div className="mt-8">{children}</div>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border-y py-12">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      {children && <div className="mt-2 max-w-prose text-muted-foreground">{children}</div>}
    </div>
  );
}
