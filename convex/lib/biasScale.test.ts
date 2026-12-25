import { describe, expect, it } from "vite-plus/test";
import { normalizeBiasLabel, normalizeFactuality, isLeftLean, isRightLean } from "./biasScale";
import { parseOutletRatingsCsv } from "../data/outletRatings";

describe("biasScale", () => {
  it("normalizes aliases to 7-point", () => {
    expect(normalizeBiasLabel("Far Left")).toBe("far-left");
    expect(normalizeBiasLabel("lean right")).toBe("center-right");
    expect(normalizeBiasLabel("Least Biased")).toBe("center");
    expect(normalizeBiasLabel("")).toBe("unknown");
  });

  it("normalizes factuality", () => {
    expect(normalizeFactuality("Very High")).toBe("very-high");
    expect(normalizeFactuality("mostly factual")).toBe("mixed");
  });

  it("sides include far buckets", () => {
    expect(isLeftLean("far-left")).toBe(true);
    expect(isRightLean("far-right")).toBe(true);
    expect(isLeftLean("center")).toBe(false);
  });

  it("parses outlet ratings csv", () => {
    const rows = parseOutletRatingsCsv();
    expect(rows.length).toBeGreaterThan(20);
    expect(rows.find((r) => r.domain === "reuters.com")?.factuality).toBe("very-high");
  });
});
