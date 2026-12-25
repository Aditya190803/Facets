import { isLeftLean, isRightLean } from "./biasScale";

export type BiasSpread = Record<string, number>;
export type BlindspotSide = "left" | "right" | "none";

const MIN_RATED_OUTLETS = 4;
const MIN_HEAVY_SIDE = 3;
const MAX_LOW_FACTUALITY_SHARE = 0.35;
/** The quiet side must be expected to supply at least this many outlets. */
const MIN_EXPECTED = 1.5;

export function countBySide(spread: BiasSpread) {
  let left = 0;
  let right = 0;
  let center = 0;
  for (const [label, n] of Object.entries(spread)) {
    if (isLeftLean(label)) left += n;
    else if (isRightLean(label)) right += n;
    else if (label === "center") center += n;
  }
  return { left, right, center, total: left + right + center };
}

/**
 * A story is a blindspot for a side when the other side covers it heavily and
 * that side barely does. Counts are distinct outlets; unrated outlets are ignored.
 *
 * `expected` is how many outlets each side would supply if coverage simply mirrored the
 * outlets we track. Where we track few outlets on one side, its silence proves nothing.
 */
export function computeStoryBlindspot(
  spread: BiasSpread,
  lowFactualityShare: number,
  expected: { left: number; right: number },
): { side: BlindspotSide; reason: string } {
  const { left, right, total } = countBySide(spread);
  if (total < MIN_RATED_OUTLETS) return { side: "none", reason: "too_few_sources" };
  if (lowFactualityShare > MAX_LOW_FACTUALITY_SHARE) {
    return { side: "none", reason: "low_factuality_cap" };
  }

  const isBlind = (light: number, heavy: number, expectedLight: number) => {
    const lightPct = (light / total) * 100;
    const heavyPct = (heavy / total) * 100;
    return (
      heavy >= MIN_HEAVY_SIDE &&
      light < 3 &&
      expectedLight >= MIN_EXPECTED &&
      lightPct <= Math.max(0, heavyPct - 33) * (30 / 37)
    );
  };
  const describe = (light: number, lightName: string, heavy: number, heavyName: string) =>
    `${heavy} of ${total} rated outlets lean ${heavyName}; ${light === 0 ? "none lean" : `only ${light} lean${light === 1 ? "s" : ""}`} ${lightName}`;

  if (isBlind(left, right, expected.left))
    return { side: "left", reason: describe(left, "left", right, "right") };
  if (isBlind(right, left, expected.right))
    return { side: "right", reason: describe(right, "right", left, "left") };
  return { side: "none", reason: "balanced" };
}

/** Share of outlets rated low or very low. "Mixed" is common and does not count. */
export function lowFactualityShare(tiers: string[]): number {
  if (!tiers.length) return 0;
  return tiers.filter((t) => t === "low" || t === "very-low").length / tiers.length;
}
