import { FACETS } from "@/lib/brand";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: { icon: "size-7", text: "text-[1.375rem]" },
  lg: { icon: "size-11", text: "text-2xl" },
};

/** Facets mark: a cut stone, blue on the left and red on the right. */
export default function Logo({
  size = "sm",
  showText = true,
}: {
  size?: keyof typeof SIZES;
  showText?: boolean;
}) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 26 26" className={cn("shrink-0", SIZES[size].icon)} aria-hidden>
        <path d="M13 1 3 9l10 16z" className="fill-bias-left" />
        <path d="m13 1 10 8-10 16z" className="fill-bias-right" />
        <path d="m13 6 4 4-4 6-4-6z" className="fill-background" />
      </svg>
      {showText && (
        <span className={cn("font-bold leading-none tracking-tight", SIZES[size].text)}>
          {FACETS.name}
        </span>
      )}
    </span>
  );
}
