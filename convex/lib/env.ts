/** Reads a non-negative integer setting, falling back when unset or malformed. */
export function intEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

export function siteUrl(): string {
  return (process.env.SITE_URL?.trim() || "https://facets.adityamer.dev").replace(/\/$/, "");
}
