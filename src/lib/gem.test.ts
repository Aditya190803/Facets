import { describe, expect, it } from "vite-plus/test";
import { gemFacets, light, type Facet } from "@/lib/gem";
import { sideOf } from "@/lib/bias";

const middleX = (f: Facet) => f.points.reduce((sum, [x]) => sum + x, 0) / 3;
const count = (facets: Facet[], label: string | null) =>
  facets.filter((f) => f.label === label && !f.hollow).length;

describe("gemFacets", () => {
  it("cuts one facet per outlet, with each side in its place", () => {
    const { facets } = gemFacets({ left: 6, center: 10, "center-right": 2, right: 3 });
    expect(facets).toHaveLength(21);
    expect(count(facets, "left")).toBe(6);
    expect(count(facets, "center")).toBe(10);
    for (const f of facets) {
      const side = f.label && sideOf(f.label);
      if (side === "left") expect(middleX(f)).toBeLessThan(0);
      if (side === "right") expect(middleX(f)).toBeGreaterThan(0);
    }
  });

  it("closes the ring for any number of outlets", () => {
    for (let n = 0; n <= 90; n++) {
      const { facets } = gemFacets({ left: n });
      expect(facets).toHaveLength(Math.max(12, n));
      expect(facets.flatMap((f) => f.points.flat()).every(Number.isFinite)).toBe(true);
      expect(facets.at(-1)?.points.at(-1)?.[0]).toBeCloseTo(gemFacets({ left: n }).table[0][0]);
    }
  });

  it("leaves unrated outlets clear and shows the quiet side as hollow", () => {
    expect(count(gemFacets({ center: 12, unknown: 3 }).facets, null)).toBe(3);
    const { facets } = gemFacets({ left: 8, center: 7, right: 1 }, "right");
    expect(facets.filter((f) => f.hollow)).toHaveLength(7);
    expect(facets.filter((f) => f.hollow).every((f) => middleX(f) > 0)).toBe(true);
  });
});

describe("light", () => {
  it("is brightest at the upper left", () => {
    const near = light([
      [-1, -2],
      [-2, -1],
      [-1, -1],
    ]);
    const far = light([
      [1, 2],
      [2, 1],
      [1, 1],
    ]);
    expect(near).toBeGreaterThan(0.9);
    expect(far).toBeLessThan(0.1);
  });
});
