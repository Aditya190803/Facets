import { describe, expect, it } from "vite-plus/test";
import { parseVerdict } from "./verdict";

const evidence = [{ title: "Reuters report", url: "https://reuters.com/a", snippet: "" }];
const reply = (o: object) => `Sure!\n\`\`\`json\n${JSON.stringify(o)}\n\`\`\``;
const base = { veracity: "Partially True", confidence: 180, explanation: "Because." };

describe("parseVerdict", () => {
  it("keeps only sources that were in the evidence", () => {
    const v = parseVerdict(
      reply({
        ...base,
        sources: [
          { url: "https://reuters.com/a" },
          { url: "https://made-up.example" },
          { url: "javascript:alert(1)" },
          null,
        ],
      }),
      evidence,
    );
    expect(v.sources).toEqual([{ name: "Reuters report", url: "https://reuters.com/a" }]);
    expect(v.veracity).toBe("partially-true");
    expect(v.confidence).toBe(100);
  });

  it("accepts sources listed as bare links", () => {
    const sources = ["https://reuters.com/a", "https://made-up.example"];
    const v = parseVerdict(reply({ ...base, veracity: "false", sources }), evidence);
    expect(v).toMatchObject({ veracity: "false", sources: [{ url: "https://reuters.com/a" }] });
  });

  it("downgrades a verdict that cites nothing", () => {
    const v = parseVerdict(reply({ ...base, veracity: "false" }), evidence);
    expect(v).toMatchObject({ veracity: "unverified", confidence: 0, sources: [] });
  });

  it("rejects replies without JSON or an explanation", () => {
    expect(() => parseVerdict("no idea", evidence)).toThrow();
    expect(() => parseVerdict(reply({ veracity: "true" }), evidence)).toThrow();
  });
});
