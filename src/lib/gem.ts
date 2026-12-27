import { BIAS_ORDER, sideCounts, sideOf, type BiasSpread, type Side } from "@/lib/bias";

export type Point = [x: number, y: number];
/** A rating, or `null` for a facet with no rated outlet behind it. */
export type Facet = { points: Point[]; label: string | null; hollow: boolean };

/** Fewer facets than this and the ring stops looking like a cut stone. */
const MIN_FACETS = 12;
export const RADIUS = { table: 200, girdle: 340, halo: 452 };

const at = (radius: number, turn: number): Point => [
  radius * Math.cos(turn * 2 * Math.PI),
  radius * Math.sin(turn * 2 * Math.PI),
];

type Slot = Pick<Facet, "label" | "hollow">;
const slots = (n: number, slot: Slot): Slot[] => Array.from({ length: n }, () => slot);

/** The ratings on one side, always from the far end of the scale to the near one. */
const cut = (spread: BiasSpread, side: Side) =>
  BIAS_ORDER.filter((l) => sideOf(l) === side).flatMap((label) =>
    slots(spread[label] ?? 0, { label, hollow: false }),
  );

/**
 * One facet per outlet: left-leaning on the left, right-leaning on the right and center above
 * and below. With `quiet`, that side is filled up with hollow facets to match the other one.
 */
export function gemFacets(spread: BiasSpread, quiet: Side | null = null, min = MIN_FACETS) {
  const { left, center, right, rated, unrated } = sideCounts(spread);
  const gap = (side: "left" | "right") =>
    slots(quiet === side ? Math.max(0, Math.abs(left - right)) : 0, { label: null, hollow: true });
  const west = [...cut(spread, "left"), ...gap("left")];
  const east = [...gap("right"), ...cut(spread, "right")];
  const clear =
    unrated + Math.max(0, min - rated - unrated - gap("left").length - gap("right").length);
  const pole = (half: (n: number) => number) => {
    const plain = slots(half(clear), { label: null, hollow: false });
    const middle = Math.ceil(plain.length / 2);
    return [
      ...plain.slice(0, middle),
      ...slots(half(center), { label: "center", hollow: false }),
      ...plain.slice(middle),
    ];
  };
  // Clockwise, starting where the left side begins.
  const order = [
    ...west,
    ...pole((n) => Math.ceil(n / 2)),
    ...east,
    ...pole((n) => Math.floor(n / 2)),
  ];

  // A strip of triangles between the table and the girdle, one per slot.
  const n = order.length;
  const outer = Math.ceil(n / 2);
  const inner = n - outer;
  const start = 0.5 - west.length / (2 * n);
  const girdle = (i: number) => at(RADIUS.girdle, start + i / outer);
  const table = (i: number) => at(RADIUS.table, start + (i + 0.5) / inner);
  let o = 0;
  let i = 0;
  const facets = order.map((slot): Facet => {
    const outward = o < outer && (o + 1) / outer < (i + 1.5) / inner;
    const points = outward
      ? [girdle(o), girdle(o + 1), table(i)]
      : [girdle(o), table(i), table(i + 1)];
    if (outward) o++;
    else i++;
    return { ...slot, points };
  });

  return {
    facets,
    table: Array.from({ length: inner }, (_, k) => table(k)),
    /** Pale facets around the stone, for decoration. */
    halo: Array.from({ length: outer }, (_, k) => {
      const tip = (j: number) => at(RADIUS.halo, start + (j + 0.5) / outer);
      return [
        [girdle(k), tip(k), girdle(k + 1)],
        [tip(k - 1), tip(k), girdle(k)],
      ];
    }).flat(),
  };
}

/** How much light a facet catches from the upper left, from 0 to 1. */
export function light(points: Point[]): number {
  const [x, y] = points.reduce(([a, b], [c, d]) => [a + c / 3, b + d / 3], [0, 0]);
  return (1 - (0.55 * x + 0.83 * y) / Math.hypot(x, y)) / 2;
}
