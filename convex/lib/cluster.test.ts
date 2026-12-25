import { describe, expect, it } from "vite-plus/test";
import { titlesMatch, jaccard, titleTokens } from "./cluster";
import { embeddingSimilarity } from "./embeddings";

describe("titlesMatch embeddings", () => {
  it("matches same-event headlines with shared entities", () => {
    expect(
      titlesMatch(
        "India and China hold border talks in Ladakh",
        "India China border talks resume in Ladakh region",
        Date.now(),
        Date.now(),
      ),
    ).toBe(true);
  });

  it("embedding path can fire when Jaccard is only moderate", () => {
    const a = "Cabinet clears new data protection rules for platforms";
    const b = "Cabinet clears data protection rules for digital platforms";
    const j = jaccard(titleTokens(a), titleTokens(b));
    const emb = embeddingSimilarity(a, b);
    expect(emb).toBeGreaterThan(0.75);
    expect(j).toBeGreaterThan(0.4);
    expect(titlesMatch(a, b, Date.now(), Date.now())).toBe(true);
  });

  it("rejects unrelated same-day headlines", () => {
    expect(
      titlesMatch(
        "Cricket team wins series in Australia",
        "Oil prices rise after OPEC meeting",
        Date.now(),
        Date.now(),
      ),
    ).toBe(false);
  });
});
