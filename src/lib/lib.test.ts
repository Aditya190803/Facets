import { ConvexError } from "convex/values";
import { describe, expect, it } from "vite-plus/test";
import { OUTLET_SEED } from "../../convex/seedData";
import { countryLabel, sideCounts } from "@/lib/bias";
import { errorMessage, plural, timeAgo } from "@/lib/format";
import { clearReadingLog, readingLog, recordRead } from "@/lib/readingLog";
import { verdictOf } from "@/lib/verdict";

describe("sideCounts", () => {
  it("adds up each side and keeps unrated outlets out of the total", () => {
    const spread = { "far-left": 1, "center-left": 2, center: 3, right: 4, unknown: 5 };
    expect(sideCounts(spread)).toEqual({ left: 3, center: 3, right: 4, unrated: 5, rated: 10 });
  });
});

describe("countryLabel", () => {
  it("names countries and handles international and missing codes", () => {
    expect([countryLabel("IN"), countryLabel("INT"), countryLabel(null)]).toEqual([
      "India",
      "International",
      "Unknown",
    ]);
  });

  it("has a name for every country in the catalogue", () => {
    const missing = OUTLET_SEED.filter((o) => countryLabel(o.country) === o.country);
    expect(missing.map((o) => o.country)).toEqual([]);
  });
});

describe("timeAgo", () => {
  const now = Date.UTC(2026, 0, 31, 12);
  const ago = (minutes: number) => timeAgo(now - minutes * 60_000, now);
  it("steps from minutes to days to a date", () => {
    expect(ago(0)).toBe("just now");
    expect(ago(5)).toBe("5 min. ago");
    expect(ago(180)).toBe("3 hr. ago");
    expect(ago(60 * 24)).toBe("yesterday");
    expect(ago(60 * 24 * 40)).toBe("Dec 22, 2025");
  });
  it("does not show future times for clocks that run ahead", () => {
    expect(ago(-10)).toBe("just now");
  });
});

describe("errorMessage", () => {
  it("shows messages meant for readers and hides internal ones", () => {
    expect(errorMessage(new ConvexError("Enter a longer topic."))).toBe("Enter a longer topic.");
    expect(errorMessage(new Error("ECONNREFUSED 10.0.0.1"))).not.toContain("ECONN");
  });
});

describe("plural", () => {
  it("handles one and irregular plurals", () => {
    expect([plural(1, "story", "stories"), plural(2, "story", "stories")]).toEqual([
      "1 story",
      "2 stories",
    ]);
  });
});

describe("verdictOf", () => {
  it("never presents a partial or unknown verdict as true", () => {
    expect(verdictOf("partially-true").label).not.toBe(verdictOf("true").label);
    expect(verdictOf("garbage").label).toBe(verdictOf("unverified").label);
  });
});

describe("reading log", () => {
  it("records, limits and clears", () => {
    for (let i = 0; i < 305; i++) recordRead("bbc", "center");
    expect(readingLog()).toHaveLength(300);
    clearReadingLog();
    expect(readingLog()).toEqual([]);
  });
  it("survives corrupt storage", () => {
    localStorage.setItem("facets-reading", "{not json");
    expect(readingLog()).toEqual([]);
    localStorage.setItem("facets-reading", '[null, 3, {"bias":"left","at":1}]');
    expect(readingLog()).toHaveLength(1);
  });
});
