import { cn } from "@/lib/utils";

/** Underlined tab, for navigation and filters. Pair it with a list that has a bottom border. */
export const tabClass = (active: boolean) =>
  cn(
    "block whitespace-nowrap border-b-[3px] py-2.5 -outline-offset-2",
    active
      ? "border-foreground font-semibold text-foreground"
      : "border-transparent text-muted-foreground hover:text-foreground",
  );
