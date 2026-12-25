/**
 * Map third-party rating dumps → Facets rows.
 * No live AllSides/MBFC scrape (license). Paste licensed CSV/JSON into import.
 */

import { normalizeBiasLabel, normalizeFactuality } from "./biasScale";

export type RatingRow = {
  domain: string;
  biasLabel: string;
  factuality: string;
  ratingSource: string;
  ownershipCategory?: string;
};

/** Common MBFC / AllSides-ish column names → Facets. */
export function mapExternalRatingRow(raw: Record<string, string>): RatingRow | null {
  const domain = (raw.domain || raw.Domain || raw.url || raw.URL || raw.website || raw.source || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];
  if (!domain) return null;

  const biasRaw =
    raw.biasLabel ||
    raw.bias ||
    raw.Bias ||
    raw.political_bias ||
    raw.allsides_bias ||
    raw.mbfc_bias ||
    "unknown";
  const factRaw =
    raw.factuality ||
    raw.Factuality ||
    raw.credibility ||
    raw.mbfc_factual ||
    raw.factual_reporting ||
    "unknown";
  const ownership =
    raw.ownershipCategory || raw.ownership || raw.Ownership || raw.owner || undefined;
  const source = raw.ratingSource || raw.source_name || raw.provider || "external-import";

  return {
    domain,
    biasLabel: normalizeBiasLabel(biasRaw),
    factuality: normalizeFactuality(factRaw),
    ratingSource: source,
    ownershipCategory: ownership?.trim() || undefined,
  };
}

/** Parse generic CSV (header row required). */
export function parseExternalCsv(csv: string): RatingRow[] {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
  const rows: RatingRow[] = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    // ponytail: no quoted-comma CSV parser; use simple split
    const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] ?? "";
    });
    const mapped = mapExternalRatingRow(obj);
    if (mapped) rows.push(mapped);
  }
  return rows;
}

export function parseExternalJson(json: string): RatingRow[] {
  const data = JSON.parse(json) as unknown;
  const arr = Array.isArray(data) ? data : (data as { outlets?: unknown[] }).outlets;
  if (!Array.isArray(arr)) return [];
  const rows: RatingRow[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const mapped = mapExternalRatingRow(item as Record<string, string>);
    if (mapped) rows.push(mapped);
  }
  return rows;
}
