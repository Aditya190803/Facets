export type ExaHit = {
  title?: string;
  url?: string;
  text?: string;
  publishedDate?: string;
};

export function exaKey(): string | null {
  return process.env.EXA_API_KEY?.trim() || null;
}

async function exaPost(path: string, body: unknown): Promise<ExaHit[]> {
  const apiKey = exaKey();
  if (!apiKey) return [];
  const res = await fetch(`https://api.exa.ai/${path}`, {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Exa ${path} ${res.status}`);
  return ((await res.json()) as { results?: ExaHit[] }).results ?? [];
}

export function exaSearch(
  query: string,
  opts: { numResults: number; includeDomains?: string[]; startPublishedDate?: string },
): Promise<ExaHit[]> {
  return exaPost("search", {
    query,
    type: "auto",
    ...opts,
    contents: { text: { maxCharacters: 600 } },
  });
}

/** Reads one page through Exa, so user-supplied URLs are never fetched by our own servers. */
export async function exaReadPage(url: string): Promise<ExaHit | null> {
  const hits = await exaPost("contents", { urls: [url], text: { maxCharacters: 6000 } });
  return hits[0] ?? null;
}
