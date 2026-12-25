import { BIAS_7, isLeftLean, isRightLean } from "../../convex/lib/biasScale";

export type Side = "left" | "center" | "right";
export type BiasSpread = Record<string, number>;

export const BIAS_ORDER = BIAS_7;

const LABELS: Record<string, string> = {
  "far-left": "Far left",
  left: "Left",
  "center-left": "Lean left",
  center: "Center",
  "center-right": "Lean right",
  right: "Right",
  "far-right": "Far right",
  unknown: "Not rated",
};

export const biasLabel = (label: string) => LABELS[label] ?? LABELS.unknown;

export function sideOf(label: string): Side | null {
  if (isLeftLean(label)) return "left";
  if (isRightLean(label)) return "right";
  return label === "center" ? "center" : null;
}

export function sideCounts(spread: BiasSpread) {
  const counts = { left: 0, center: 0, right: 0, unrated: 0, rated: 0 };
  for (const [label, n] of Object.entries(spread)) {
    const side = sideOf(label);
    if (side) {
      counts[side] += n;
      counts.rated += n;
    } else counts.unrated += n;
  }
  return counts;
}

const FACTUALITY: Record<string, string> = {
  "very-high": "Very high",
  high: "High",
  mixed: "Mixed",
  low: "Low",
  "very-low": "Very low",
};
export const factualityLabel = (tier: string) => FACTUALITY[tier] ?? "Not rated";

const OWNERSHIP: Record<string, string> = {
  independent: "Independent",
  media_conglomerate: "Media group",
  corporation: "Private or corporate",
  government: "Public or state funded",
};
export const ownershipLabel = (o: string | null) => (o && OWNERSHIP[o]) || "Unknown";

// Written out because Intl.DisplayNames differs between Node and browsers, which breaks hydration.
const COUNTRIES: Record<string, string> = {
  AU: "Australia",
  CA: "Canada",
  DE: "Germany",
  FR: "France",
  GB: "United Kingdom",
  HK: "Hong Kong",
  IE: "Ireland",
  IL: "Israel",
  IN: "India",
  INT: "International",
  NZ: "New Zealand",
  PK: "Pakistan",
  QA: "Qatar",
  SG: "Singapore",
  UA: "Ukraine",
  US: "United States",
};
export const countryLabel = (code: string | null) =>
  (code && (COUNTRIES[code] ?? code)) || "Unknown";
