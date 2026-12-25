import { describe, expect, it } from "vite-plus/test";
import { mentionsPhrase, topicsForTitles } from "./topics";
import { isoWeekKey } from "./time";

describe("topics", () => {
  it("tags headlines by keyword", () => {
    expect(topicsForTitles(["Senate votes on tariff bill"])).toEqual(
      expect.arrayContaining(["politics", "business"]),
    );
    expect(topicsForTitles(["A quiet day in the village"])).toEqual([]);
  });

  it("matches whole phrases only", () => {
    expect(mentionsPhrase("Local business grows", "us")).toBe(false);
    expect(mentionsPhrase("U.S. Supreme Court rules", "supreme court")).toBe(true);
    expect(mentionsPhrase("Anything", "!!")).toBe(false);
  });
});

describe("isoWeekKey", () => {
  it("handles year boundaries", () => {
    expect(isoWeekKey(Date.UTC(2026, 11, 31))).toBe("2026-W53");
    expect(isoWeekKey(Date.UTC(2027, 0, 1))).toBe("2026-W53");
    expect(isoWeekKey(Date.UTC(2027, 0, 4))).toBe("2027-W01");
  });
});
