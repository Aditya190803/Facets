import { describe, expect, it } from "vite-plus/test";
import { normalizeBiasLabel, normalizeFactuality, isLeftLean, isRightLean } from "./biasScale";
import { OUTLET_SEED } from "./outletCatalogue";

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

  it("rates every catalogue outlet with a valid label, once", () => {
    for (const o of OUTLET_SEED) {
      expect(normalizeBiasLabel(o.biasLabel), o.id).toBe(o.biasLabel);
      expect(normalizeFactuality(o.factuality), o.id).toBe(o.factuality);
      expect(new URL(o.feedUrl).protocol, o.id).toBe("https:");
    }
    expect(new Set(OUTLET_SEED.map((o) => o.id)).size).toBe(OUTLET_SEED.length);
    expect(new Set(OUTLET_SEED.map((o) => o.domain)).size).toBe(OUTLET_SEED.length);
  });
});
