import { describe, expect, it } from "vite-plus/test";
import { mapExternalRatingRow, parseExternalCsv, parseExternalJson } from "./externalRatings";

describe("externalRatings", () => {
  it("maps MBFC-ish columns", () => {
    const r = mapExternalRatingRow({
      domain: "https://www.example.com/news",
      mbfc_bias: "Left",
      mbfc_factual: "High",
      ownership: "independent",
    });
    expect(r?.domain).toBe("example.com");
    expect(r?.biasLabel).toBe("left");
    expect(r?.factuality).toBe("high");
  });

  it("parses csv", () => {
    const csv = `domain,bias,factuality\nfoo.com,right,mixed\n`;
    expect(parseExternalCsv(csv)[0].biasLabel).toBe("right");
  });

  it("parses json array", () => {
    const rows = parseExternalJson(JSON.stringify([{ Domain: "bar.com", Bias: "center" }]));
    expect(rows[0].domain).toBe("bar.com");
  });
});
