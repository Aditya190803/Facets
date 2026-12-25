/**
 * Hand-curated rating overrides (CSV-shaped).
 * Import via `npx convex run seed:importRatings`.
 * Columns: domain,biasLabel,factuality,ratingSource,ownershipCategory
 */
export const OUTLET_RATINGS_CSV = `domain,biasLabel,factuality,ratingSource,ownershipCategory
thehindu.com,center-left,high,manual-seed+scale,independent
indianexpress.com,center-left,high,manual-seed+scale,media_conglomerate
ndtv.com,center-left,high,manual-seed+scale,corporation
timesofindia.com,center,mixed,manual-seed+scale,media_conglomerate
hindustantimes.com,center-left,high,manual-seed+scale,media_conglomerate
indiatoday.in,center,mixed,manual-seed+scale,media_conglomerate
thewire.in,left,high,manual-seed+scale,independent
scroll.in,left,high,manual-seed+scale,independent
wionews.com,center,mixed,manual-seed+scale,media_conglomerate
republicworld.com,right,mixed,manual-seed+scale,corporation
news18.com,center,mixed,manual-seed+scale,media_conglomerate
firstpost.com,center-left,mixed,manual-seed+scale,media_conglomerate
livemint.com,center-left,high,manual-seed+scale,media_conglomerate
deccanherald.com,center-left,high,manual-seed+scale,independent
tribuneindia.com,center,high,manual-seed+scale,independent
zeenews.india.com,right,mixed,manual-seed+scale,media_conglomerate
abplive.com,center-right,mixed,manual-seed+scale,media_conglomerate
economictimes.indiatimes.com,center,high,manual-seed+scale,media_conglomerate
business-standard.com,center,high,manual-seed+scale,independent
outlookindia.com,center-left,mixed,manual-seed+scale,independent
thequint.com,center-left,mixed,manual-seed+scale,independent
newslaundry.com,left,high,manual-seed+scale,independent
dnaindia.com,center,mixed,manual-seed+scale,media_conglomerate
freepressjournal.in,center,mixed,manual-seed+scale,independent
bbc.com,center-left,high,manual-seed+scale,government
reuters.com,center,very-high,manual-seed+scale,corporation
aljazeera.com,center-left,mixed,manual-seed+scale,government
opindia.com,right,low,manual-seed+scale,independent
swarajyamag.com,right,mixed,manual-seed+scale,independent
theprint.in,center-left,high,manual-seed+scale,independent
`;

export type RatingRow = {
  domain: string;
  biasLabel: string;
  factuality: string;
  ratingSource: string;
  ownershipCategory?: string;
};

export function parseOutletRatingsCsv(csv: string = OUTLET_RATINGS_CSV): RatingRow[] {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const rows: RatingRow[] = [];
  for (const line of lines.slice(1)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const [domain, biasLabel, factuality, ratingSource, ownershipCategory] = t
      .split(",")
      .map((s) => s.trim());
    if (!domain || !biasLabel) continue;
    rows.push({
      domain: domain.toLowerCase(),
      biasLabel,
      factuality: factuality || "unknown",
      ratingSource: ratingSource || "manual-seed",
      ownershipCategory: ownershipCategory || undefined,
    });
  }
  return rows;
}
