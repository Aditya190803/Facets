import { describe, expect, it } from "vite-plus/test";
import { storyMatchScore, titleTokens } from "./cluster";

/** Real headlines, collected 2026-12-25. */
describe("storyMatchScore", () => {
  it.each([
    [
      "Trump Will Reluctantly Sign Chip-Export Bill",
      "Trump Says He Will Sign Chip Export Control Legislation",
    ],
    [
      "Dutch court bans sale of Meta smart glasses over personal privacy concerns",
      "Dutch court orders Meta to halt smart glasses sales over privacy fears",
    ],
    [
      "Pedestrian, 18, dies after being hit by marked police car in south London",
      "Teenage pedestrian dies after being hit by Metropolitan Police car",
    ],
    [
      "Delhi: 70 domestic flights cancelled as thick fog reduces visibility",
      "Delhi fog: 70 flights cancelled, 16 delayed at IGI Airport as dense fog disrupts operations",
    ],
  ])("joins the same event: %s", (a, b) => {
    expect(storyMatchScore(a, [b])).toBeGreaterThan(0);
  });

  it.each([
    ["Cricket team wins series in Australia", "Oil prices rise after OPEC meeting"],
    [
      "Why we can’t get enough of dystopian stories",
      "The Christian Singer Who Can’t Get Enough Of Christmas",
    ],
    ["Trump says he will sign farm bill", "Trump says he will visit Japan"],
    ["Police kill man in Texas", "Police arrest man in Ohio"],
  ])("keeps different events apart: %s", (a, b) => {
    expect(storyMatchScore(a, [b])).toBe(0);
  });

  it("rejects a headline that matches one outlier but not the story as a whole", () => {
    const story = [
      "Suicide bomber kills 27 at funeral in Pakistan",
      "At least 27 killed in funeral bombing in northwest Pakistan",
      "Pakistan funeral attack: death toll climbs to 27",
      "Apple unveils foldable iPhone in Cupertino",
    ];
    expect(storyMatchScore("Apple unveils foldable iPhone at Cupertino event", story)).toBe(0);
  });

  it("normalises accents, possessives and plurals", () => {
    expect(titleTokens("Macron’s cafés")).toEqual(titleTokens("Macron cafe"));
  });
});
