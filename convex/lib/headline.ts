import { compareTitles, titleTokens } from "./cluster";
import { toPlainText } from "./text";

const LIFESTYLE =
  /\b(wayfair|way day|best (?:amazon |black friday |cyber monday )?deals|deals to shop|shop this week|promo codes?|coupon|high-yield savings|hair dryer|aluminum foil|gift ideas|horoscopes?|crossword|wordle|connections hints|lottery (?:results|numbers)|quiz of the week)\b/i;
/** Digests that mention several stories at once and would glue them together. */
const ROUNDUP =
  /^(?:rush hour|news wrap|the national\b|morning (?:briefing|brief|bid)|evening (?:briefing|brief)|daybreak\b|today['’]s? (?:news|headlines))|\b(?:as it happened|news quiz|top (?:headlines|stories)|daybreak (?:europe|asia|australia)|week in pictures)\b/i;
const PREFIX =
  /^(?:opinion|analysis|watch|video|podcast|exclusive|breaking(?: news)?|live(?: updates)?|listen|photos?|explained|editorial)\s*[:|]\s*/i;
const LIVE_SUFFIX = /\s*[-–—|:]\s*live(?: updates| news| blog)?!?$/i;

export function cleanHeadline(title: string): string {
  return toPlainText(title).replace(PREFIX, "").replace(LIVE_SUFFIX, "").trim();
}

/** Drops shopping posts, puzzles, roundups, stubs, and headlines mostly in a non-Latin script. */
export function isLikelyNewsHeadline(title: string): boolean {
  const t = cleanHeadline(title);
  if (t.length < 15 || t.split(" ").length < 3 || LIFESTYLE.test(t) || ROUNDUP.test(t))
    return false;
  const letters = t.match(/\p{L}/gu)?.length ?? 0;
  const latin = t.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return latin >= letters * 0.8;
}

/** Picks the headline most like the others, preferring plain ones of moderate length. */
export function pickCanonicalTitle(titles: string[]): string {
  const candidates = [...new Set(titles.map(cleanHeadline))].filter(isLikelyNewsHeadline);
  if (!candidates.length) return cleanHeadline(titles[0] ?? "") || "Untitled story";
  const tokens = candidates.map(titleTokens);
  const score = (title: string, i: number) => {
    let n = 0;
    for (const other of tokens) n += compareTitles(tokens[i], other).score / tokens.length;
    n -= Math.abs(title.length - 75) / 300;
    if (title.includes(":")) n -= 0.05;
    if (/["“”‘]|(?:^|\s)'/.test(title)) n -= 0.05;
    if (title.includes("?")) n -= 0.15;
    return n;
  };
  const scores = candidates.map(score);
  return candidates[scores.indexOf(Math.max(...scores))];
}
