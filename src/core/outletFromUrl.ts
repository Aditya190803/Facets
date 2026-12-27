import { OUTLET_SEED, type OutletSeedRow } from "./outletCatalogue";
import { normalizeDomain } from "./text";

const BY_HOST = new Map<string, OutletSeedRow>();
for (const outlet of OUTLET_SEED) {
  for (const host of [outlet.domain, ...(outlet.aliases ?? [])]) BY_HOST.set(host, outlet);
}

/** Finds the catalogue outlet for a URL or host, trying parent domains in turn. */
export function outletForHost(urlOrHost: string): OutletSeedRow | null {
  let host = normalizeDomain(urlOrHost);
  while (host.includes(".")) {
    const hit = BY_HOST.get(host);
    if (hit) return hit;
    host = host.slice(host.indexOf(".") + 1);
  }
  return null;
}
