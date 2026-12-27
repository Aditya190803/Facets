import { TOKEN_WEIGHTS } from "./tokenWeights";

const STOP = new Set(
  "a an the and or but if so than then in on at to for of off is are was were be been being with from as by it its this that these those not no yes he she him her his they them their we our you your i my me who what when where why how which said say says will can could would should may might must about into over after before during amid against between under up out down more most new now just also has have had do does did get gets got here there all any some enough want make made best cant dont wont isnt really still one two three first last year years day days week time live latest update updates news report reports reveal reveals".split(
    " ",
  ),
);

function stem(word: string): string {
  if (word.length > 5) {
    if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
    if (word.endsWith("ing")) return word.slice(0, -3).replace(/([^aeiouls])\1$/, "$1");
    if (word.endsWith("ed")) return word.slice(0, -2).replace(/([^aeiouls])\1$/, "$1");
  }
  if (word.length > 4 && /(?:[sxz]|[cs]h)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !/(?:ss|us|is)$/.test(word))
    return word.slice(0, -1);
  return word.length > 4 && word.endsWith("e") ? word.slice(0, -1) : word;
}

/** Content words of a headline, lightly stemmed, without stop words. */
export function titleTokens(title: string): Set<string> {
  const words = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’']s\b/g, "")
    .replace(/[’'.]/g, "")
    .split(/[^a-z0-9]+/);
  const tokens = new Set<string>();
  for (const w of words) {
    if (!STOP.has(w) && (w.length > 2 || /^(?:us|uk|eu|un|ai|\d+)$/.test(w))) tokens.add(stem(w));
  }
  return tokens;
}

/** Everyday headline words count for little; names and rare words count in full. */
export function tokenWeight(token: string): number {
  return TOKEN_WEIGHTS[token] ?? 1;
}

export type TitleMatch = {
  /** Weighted Dice overlap, 0..1. */
  score: number;
  /** Summed weight of the shared words: how much evidence the score rests on. */
  shared: number;
};

export function compareTitles(a: Set<string>, b: Set<string>): TitleMatch {
  let shared = 0;
  let total = 0;
  for (const t of a) {
    const w = tokenWeight(t);
    total += w;
    if (b.has(t)) shared += w;
  }
  for (const t of b) total += tokenWeight(t);
  return { score: total === 0 ? 0 : (2 * shared) / total, shared };
}

const MIN_SCORE = 0.42;
export const MIN_SHARED = 1.5;
/** Every headline already in the story must be at least this close, on average. */
const MIN_MEAN = 0.28;

/**
 * How well a headline fits a story, or 0 when it does not belong. The best match
 * decides; the mean stops a story drifting from topic to topic one link at a time.
 */
export function storyMatchScore(title: string, storyTitles: string[]): number {
  if (!storyTitles.length) return 0;
  const tokens = titleTokens(title);
  let best = 0;
  let sum = 0;
  for (const other of storyTitles) {
    const { score, shared } = compareTitles(tokens, titleTokens(other));
    sum += score;
    if (shared >= MIN_SHARED && score > best) best = score;
  }
  return best >= MIN_SCORE && sum / storyTitles.length >= MIN_MEAN ? best : 0;
}
