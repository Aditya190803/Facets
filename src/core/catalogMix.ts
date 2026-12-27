import { OUTLET_SEED } from "./outletCatalogue";
import { isLeftLean, isRightLean } from "./biasScale";

type Mix = { left: number; right: number };
const MIN_OUTLETS = 8;

function mixOf(rows: typeof OUTLET_SEED): Mix {
  const share = (match: (label: string) => boolean) =>
    rows.filter((o) => match(o.biasLabel)).length / rows.length;
  return { left: share(isLeftLean), right: share(isRightLean) };
}

const active = OUTLET_SEED.filter((o) => o.enabled !== false && o.biasLabel !== "unknown");
const overall = mixOf(active);
const byCountry = new Map<string, Mix>();
for (const country of new Set(active.map((o) => o.country))) {
  const rows = active.filter((o) => o.country === country);
  byCountry.set(country, rows.length >= MIN_OUTLETS ? mixOf(rows) : overall);
}

/** Outlets each side would supply if these countries' tracked outlets covered it evenly. */
export function expectedCoverage(countries: (string | undefined)[]): Mix {
  const sum = { left: 0, right: 0 };
  for (const c of countries) {
    const mix = (c && byCountry.get(c)) || overall;
    sum.left += mix.left;
    sum.right += mix.right;
  }
  return sum;
}
