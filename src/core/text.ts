/** Text and URL hygiene for untrusted input (RSS items, AI output, search hits). */

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  ndash: "–",
  mdash: "—",
  hellip: "…",
};

export function decodeEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] !== "#") return ENTITIES[body.toLowerCase()] ?? whole;
    const hex = body[1].toLowerCase() === "x";
    const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 31 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      ? String.fromCodePoint(code)
      : " ";
  });
}

/** Markup → plain text. Decodes twice because feeds often double-escape. */
export function toPlainText(input: string): string {
  const strip = (s: string) => s.replace(/<[^>]*>/g, " ");
  return strip(decodeEntities(strip(decodeEntities(input))))
    .replace(/\s+/g, " ")
    .trim();
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > max * 0.5 ? space : undefined).trimEnd()}…`;
}

/** Returns a normalized http(s) URL, or null for anything else (javascript:, data:, junk). */
export function safeHttpUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

const TRACKING = /^(utm_|at_|fbclid$|gclid$|cmpid$|ncid$|ftag$|smid$|partner$|cid$)/i;

/** Drops tracking parameters and fragments so one article has one URL. */
export function canonicalArticleUrl(input: unknown): string | null {
  const safe = safeHttpUrl(input);
  if (!safe) return null;
  const url = new URL(safe);
  url.hash = "";
  // Copied first: deleting while iterating skips keys.
  // oxlint-disable-next-line unicorn/no-useless-spread
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING.test(key)) url.searchParams.delete(key);
  }
  return url.toString();
}

export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#:]/)[0];
}

export function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Postgres rejects NUL characters, and half an emoji inside JSON. */
export const storable = (input: string) => input.replaceAll("\0", "").toWellFormed();
