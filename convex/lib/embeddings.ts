/**
 * Lightweight title embeddings for clustering.
 * Default: hashed bag-of-words (no API key).
 * Optional: OpenAI-compatible embeddings if EMBEDDING_API_KEY is set (used offline via cosine cache later).
 */

const DIM = 64;

function hashToken(t: string): number {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h;
}

/** Deterministic hashed BoW + bigrams in R^DIM (L2-normalized). */
export function hashEmbed(text: string, dim = DIM): Float64Array {
  const v = new Float64Array(dim);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2);
  const feats = [...tokens];
  for (let i = 0; i < tokens.length - 1; i++) feats.push(`${tokens[i]}_${tokens[i + 1]}`);
  for (const t of feats) {
    const h = hashToken(t);
    const idx = Math.abs(h) % dim;
    const sign = h & 1 ? 1 : -1;
    v[idx] += sign * (t.includes("_") ? 1.25 : 1);
  }
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += v[i] * v[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < dim; i++) v[i] /= norm;
  return v;
}

export function cosine(a: Float64Array, b: Float64Array): number {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}

/** Semantic similarity in [0,1] from hashed embeddings (cosine mapped). */
export function embeddingSimilarity(a: string, b: string): number {
  const cos = cosine(hashEmbed(a), hashEmbed(b));
  // map [-1,1] → [0,1]
  return (cos + 1) / 2;
}
