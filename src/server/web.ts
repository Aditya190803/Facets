/** Web search and page reading through a self-hosted Firecrawl server. */

const DEFAULT_BASE = "https://firecrawl.adityamer.dev";
const SEARCH_ATTEMPTS = 4;
const RETRY_MS = 2000;
/** Search results have no text, so the first few pages are read as well. */
const PAGES_READ = 5;

export type WebPage = { url: string; title: string; text: string };

export function webConfigured(): boolean {
  return Boolean(process.env.FIRECRAWL_API_KEY?.trim());
}

async function firecrawl<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  const base = (process.env.FIRECRAWL_BASE_URL?.trim() || DEFAULT_BASE).replace(/\/$/, "");
  const res = await fetch(`${base}/v2/${path}`, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY?.trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Firecrawl ${path} ${res.status}`);
  const json = (await res.json()) as { success?: boolean; data?: T };
  if (!json.success || !json.data) throw new Error(`Firecrawl ${path} returned no data`);
  return json.data;
}

/** Reads one page through Firecrawl, so user-supplied URLs are never fetched by our own servers. */
export async function readPage(url: string, timeoutMs = 20_000): Promise<WebPage> {
  const page = await firecrawl<{
    title?: string;
    description?: string;
    markdown?: string;
    statusCode?: number;
  }>("scrape", { url, formats: [{ type: "markdown" }], onlyMainContent: true }, timeoutMs);
  // An error page's text says nothing about the claim.
  if (page.statusCode && page.statusCode >= 400)
    throw new Error(`page returned ${page.statusCode}`);
  return {
    url,
    title: page.title ?? "",
    text: [page.description, page.markdown].filter(Boolean).join("\n\n"),
  };
}

/** The server's free search providers refuse some requests, and usually accept a later one. */
async function search(query: string, limit: number) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await firecrawl<{ url?: string; title?: string }[]>(
        "search",
        { query, limit },
        10_000,
      );
    } catch (e) {
      if (attempt === SEARCH_ATTEMPTS) throw e;
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS * attempt));
    }
  }
}

export async function searchWeb(query: string, limit: number): Promise<WebPage[]> {
  const hits = (await search(query, limit)).filter((h) => h.url);
  return Promise.all(
    hits.map(async (hit, i) => {
      const found = { url: hit.url!, title: hit.title ?? "", text: "" };
      if (i >= PAGES_READ) return found;
      const page = await readPage(found.url, 10_000).catch(() => null);
      return page ? { ...found, text: page.text } : found;
    }),
  );
}
