import { biasFill } from "@/components/story/BiasBar";
import type { BiasSpread, Side } from "@/lib/bias";
import { gemFacets, light, RADIUS, type Point } from "@/lib/gem";
import { cn } from "@/lib/utils";

const path = (points: Point[]) =>
  points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/**
 * A story's coverage as a cut stone, one facet per outlet. It is a picture of numbers that
 * the page also gives in words, so it is hidden from screen readers.
 */
export function Gem({
  spread,
  quiet = null,
  halo = false,
  className,
}: {
  spread: BiasSpread;
  /** The side that barely covers the story, drawn as hollow facets. */
  quiet?: Side | null;
  halo?: boolean;
  className?: string;
}) {
  const gem = gemFacets(spread, quiet, halo ? 20 : undefined);
  const blank = !Object.keys(spread).length;
  const size = (halo ? RADIUS.halo : RADIUS.girdle) + 6;
  return (
    <svg
      aria-hidden
      viewBox={`${-size} ${-size} ${size * 2} ${size * 2}`}
      strokeLinejoin="round"
      strokeWidth={halo ? 2.5 : 1.25}
      className={cn("pointer-events-none stroke-background", className)}
    >
      {halo &&
        gem.halo.map((points, i) => (
          <polygon
            key={i}
            points={path(points)}
            className={i % 2 ? "fill-facet-faint" : "fill-facet"}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      {/* Hollow facets go first, so their dashes stay under the edges of the cut ones. */}
      {gem.facets.map(
        ({ points, hollow }, i) =>
          hollow && (
            <polygon
              key={i}
              points={path(points)}
              className="fill-background stroke-muted-foreground"
              strokeWidth={1}
              strokeDasharray="3 2.5"
              vectorEffect="non-scaling-stroke"
            />
          ),
      )}
      {gem.facets.map(
        ({ points, label, hollow }, i) =>
          !hollow && (
            <polygon
              key={i}
              points={path(points)}
              className={label ? biasFill(label) : "fill-facet"}
              fillOpacity={label ? 1 - 0.24 * light(points) - (i % 2 ? 0.08 : 0) : undefined}
              vectorEffect="non-scaling-stroke"
            />
          ),
      )}
      {halo && !blank && <polygon points={path(gem.table)} className="fill-card" />}
    </svg>
  );
}

/** A large uncut stone, behind the top corner of ordinary pages. */
export function GemBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 -top-24 h-[34rem] overflow-hidden"
    >
      <Gem
        spread={{}}
        halo
        className="absolute -right-64 -top-72 hidden w-[50rem] rotate-[9deg] [mask-image:linear-gradient(to_bottom,black_50%,transparent)] md:block"
      />
    </div>
  );
}
