import { describe, expect, it } from "vite-plus/test";
import { embeddingSimilarity, hashEmbed, cosine } from "./embeddings";

describe("embeddings", () => {
  it("similar headlines score higher than unrelated", () => {
    const a = "Modi visits Delhi for cabinet meeting on budget";
    const b = "PM Modi in Delhi for budget cabinet meeting";
    const c = "Football team wins championship in Madrid";
    expect(embeddingSimilarity(a, b)).toBeGreaterThan(embeddingSimilarity(a, c));
  });

  it("hashEmbed is L2-normalized", () => {
    const v = hashEmbed("hello world news india");
    let n = 0;
    for (let i = 0; i < v.length; i++) n += v[i] * v[i];
    expect(Math.sqrt(n)).toBeCloseTo(1, 5);
  });

  it("identical cosine is 1", () => {
    const v = hashEmbed("same title here");
    expect(cosine(v, v)).toBeCloseTo(1, 5);
  });
});
