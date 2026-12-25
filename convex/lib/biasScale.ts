/** 7-point bias scale + free-text normalizer. */

export const BIAS_7 = [
  "far-left",
  "left",
  "center-left",
  "center",
  "center-right",
  "right",
  "far-right",
] as const;

export type Bias7 = (typeof BIAS_7)[number];

export type BiasLabel = Bias7 | "unknown";

const ALIASES: Record<string, BiasLabel> = {
  "far left": "far-left",
  farleft: "far-left",
  "far-left": "far-left",
  left: "left",
  liberal: "left",
  "center left": "center-left",
  "centre-left": "center-left",
  "centre left": "center-left",
  "center-left": "center-left",
  "lean left": "center-left",
  center: "center",
  centre: "center",
  leastbiased: "center",
  "least biased": "center",
  "center right": "center-right",
  "centre-right": "center-right",
  "centre right": "center-right",
  "center-right": "center-right",
  "lean right": "center-right",
  right: "right",
  conservative: "right",
  "far right": "far-right",
  farright: "far-right",
  "far-right": "far-right",
  unknown: "unknown",
};

/** Map free text / external ratings → 7-point label. */
export function normalizeBiasLabel(raw: string | null | undefined): BiasLabel {
  if (!raw?.trim()) return "unknown";
  const key = raw.trim().toLowerCase().replace(/_/g, "-");
  if (ALIASES[key]) return ALIASES[key];
  const compact = key.replace(/\s+/g, " ");
  if (ALIASES[compact]) return ALIASES[compact];
  // already a known token without spaces
  if ((BIAS_7 as readonly string[]).includes(key)) return key as Bias7;
  return "unknown";
}

/** Collapse 7-point → left/right sides for blindspot formulas. */
export function isLeftLean(label: string): boolean {
  return label === "far-left" || label === "left" || label === "center-left";
}

export function isRightLean(label: string): boolean {
  return label === "far-right" || label === "right" || label === "center-right";
}

export const BIAS_SCORE: Record<BiasLabel, number> = {
  "far-left": -3,
  left: -2,
  "center-left": -1,
  center: 0,
  "center-right": 1,
  right: 2,
  "far-right": 3,
  unknown: 0,
};

export const FACTUALITY_TIERS = [
  "very-high",
  "high",
  "mixed",
  "low",
  "very-low",
  "unknown",
] as const;

export function normalizeFactuality(raw: string | null | undefined): string {
  if (!raw?.trim()) return "unknown";
  const key = raw.trim().toLowerCase().replace(/_/g, "-").replace(/\s+/g, "-");
  if (key === "veryhigh") return "very-high";
  if (key === "verylow") return "very-low";
  if ((FACTUALITY_TIERS as readonly string[]).includes(key)) return key;
  if (key === "medium" || key === "mostly-factual") return "mixed";
  return "unknown";
}
