/** Articles opened from Facets, kept in this browser only and never sent anywhere. */
const KEY = "facets-reading";
const MAX = 300;

export type ReadEntry = { outletId: string; bias: string; at: number };

export function readingLog(): ReadEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is ReadEntry => typeof e?.bias === "string" && typeof e?.at === "number",
    );
  } catch {
    return [];
  }
}

export function recordRead(outletId: string, bias: string) {
  try {
    const next = [...readingLog(), { outletId, bias, at: Date.now() }].slice(-MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or full storage: the link still works.
  }
}

export function clearReadingLog() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}
