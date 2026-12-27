import { BIAS_ORDER, biasLabel, sideCounts, type BiasSpread } from "@/lib/bias";
import { cn } from "@/lib/utils";

/** Written out in full because Tailwind only sees literal class names. */
const FILL: Record<string, string> = {
  "far-left": "fill-bias-far-left",
  left: "fill-bias-left",
  "center-left": "fill-bias-center-left",
  center: "fill-bias-center",
  "center-right": "fill-bias-center-right",
  right: "fill-bias-right",
  "far-right": "fill-bias-far-right",
};
export const biasFill = (label: string) => FILL[label] ?? "fill-muted-foreground/40";

export function BiasDot({ label, className }: { label: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>
      <svg viewBox="0 0 10 10" className={cn("size-2.5", biasFill(label))} aria-hidden>
        <path d="M5 0l5 5-5 5-5-5z" />
      </svg>
      {biasLabel(label)}
    </span>
  );
}

/** Past this many, a row of diamonds is too fine to read, so it shows shares instead. */
const MAX_DIAMONDS = 60;
const DIAMOND = { width: 14, height: 22, gap: 2 };

/** Coverage by side: one diamond per rated outlet, from far left to far right. */
export function BiasBar({ spread, large = false }: { spread: BiasSpread; large?: boolean }) {
  const { left, center, right, rated } = sideCounts(spread);
  if (!rated) return <p className="text-xs text-muted-foreground">No rated outlets yet</p>;
  const scale = Math.min(1, MAX_DIAMONDS / rated);
  const labels = BIAS_ORDER.flatMap((label) =>
    Array.from({ length: Math.ceil((spread[label] ?? 0) * scale) }, () => label),
  );
  const { width, height, gap } = DIAMOND;
  const total = labels.length * (width + gap) - gap;
  return (
    <div>
      <svg
        role="img"
        aria-label={`Coverage by rated outlets: ${left} left, ${center} center, ${right} right`}
        viewBox={`0 0 ${total} ${height}`}
        preserveAspectRatio="none"
        className={cn("max-w-full", large ? "h-8" : "h-[1.375rem]")}
        width={total * (large ? 1.45 : 1)}
      >
        {labels.map((label, i) => (
          <path
            key={i}
            d={`M${i * (width + gap) + width / 2} 0l${width / 2} ${height / 2}-${width / 2} ${height / 2}-${width / 2}-${height / 2}z`}
            className={biasFill(label)}
          />
        ))}
      </svg>
      <p
        aria-hidden
        className={cn(
          "mt-1.5 flex gap-4 tabular-nums text-muted-foreground",
          large ? "text-sm" : "text-xs",
        )}
      >
        <span>Left {left}</span>
        <span>Center {center}</span>
        <span>Right {right}</span>
      </p>
    </div>
  );
}

const KEY = [
  { side: "left", label: "left" },
  { side: "center", label: "center" },
  { side: "right", label: "right" },
] as const;

/** The same counts in words, for beside a gem. */
export function SideKey({ spread, className }: { spread: BiasSpread; className?: string }) {
  const counts = sideCounts(spread);
  if (!counts.rated) return <p className={className}>No rated outlets yet</p>;
  return (
    <ul className={cn("flex flex-wrap gap-x-6 gap-y-2 font-semibold tabular-nums", className)}>
      {KEY.map(({ side, label }) => (
        <li key={side} className="flex items-center gap-2">
          <svg viewBox="0 0 10 10" className={cn("size-3.5", biasFill(label))} aria-hidden>
            <path d="M5 0l5 5-5 5-5-5z" />
          </svg>
          {counts[side]} {side}
        </li>
      ))}
    </ul>
  );
}
