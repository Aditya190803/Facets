import { BIAS_ORDER, biasLabel, sideCounts, type BiasSpread } from "@/lib/bias";
import { cn } from "@/lib/utils";

/** Written out in full because Tailwind only sees literal class names. */
const FILL: Record<string, string> = {
  "far-left": "bg-bias-far-left",
  left: "bg-bias-left",
  "center-left": "bg-bias-center-left",
  center: "bg-bias-center",
  "center-right": "bg-bias-center-right",
  right: "bg-bias-right",
  "far-right": "bg-bias-far-right",
};
export const biasFill = (label: string) => FILL[label] ?? "bg-muted-foreground/40";

export function BiasDot({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={cn("size-2 rounded-full", biasFill(label))} aria-hidden />
      {biasLabel(label)}
    </span>
  );
}

/** Coverage by side, one segment per rating from far left to far right. */
export function BiasBar({ spread, large = false }: { spread: BiasSpread; large?: boolean }) {
  const { left, center, right, rated } = sideCounts(spread);
  if (!rated) return <p className="text-xs text-muted-foreground">No rated outlets yet</p>;
  return (
    <div>
      <div
        role="img"
        aria-label={`Coverage by rated outlets: ${left} left, ${center} center, ${right} right`}
        className={cn("flex gap-px overflow-hidden rounded-sm", large ? "h-4" : "h-2")}
      >
        {BIAS_ORDER.map((label) =>
          spread[label] ? (
            <span key={label} className={biasFill(label)} style={{ flexGrow: spread[label] }} />
          ) : null,
        )}
      </div>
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
