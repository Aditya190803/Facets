import { describe, expect, it } from "vite-plus/test";
import { computeStoryBlindspot, lowFactualityShare } from "./blindspotFormula";
import { expectedCoverage } from "./catalogMix";

const even = { left: 3, right: 3 };

describe("computeStoryBlindspot", () => {
  it("flags the side that barely covers a story", () => {
    const left = computeStoryBlindspot(
      { right: 5, "center-right": 2, center: 1, left: 1 },
      0.1,
      even,
    );
    expect(left).toEqual({
      side: "left",
      reason: "7 of 9 rated outlets lean right; only 1 leans left",
    });
    const right = computeStoryBlindspot({ "center-left": 4, center: 1 }, 0, even);
    expect(right).toEqual({
      side: "right",
      reason: "4 of 5 rated outlets lean left; none lean right",
    });
  });

  it("stays quiet when balanced, thin, or resting on unrated outlets", () => {
    expect(computeStoryBlindspot({ left: 2, right: 2, center: 2 }, 0, even).side).toBe("none");
    expect(computeStoryBlindspot({ right: 3 }, 0, even).side).toBe("none");
    expect(computeStoryBlindspot({ right: 1, center: 4 }, 0, even).side).toBe("none");
    expect(computeStoryBlindspot({ right: 2, unknown: 9 }, 0, even).side).toBe("none");
  });

  it("does not promote stories carried mainly by low-factuality outlets", () => {
    const share = lowFactualityShare(["low", "very-low", "mixed", "high"]);
    expect(share).toBe(0.5);
    expect(computeStoryBlindspot({ right: 5 }, share, even).reason).toBe("low_factuality_cap");
  });

  it("ignores a side we barely track in that country", () => {
    const spread = { "center-left": 3, center: 2 };
    const inIndia = expectedCoverage(Array(5).fill("IN"));
    const inUS = expectedCoverage(Array(5).fill("US"));
    expect(computeStoryBlindspot(spread, 0, inIndia).side).toBe("none");
    expect(computeStoryBlindspot(spread, 0, inUS).side).toBe("right");
  });
});
