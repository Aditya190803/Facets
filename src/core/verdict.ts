import { safeHttpUrl, truncate } from "./text";

export const VERACITIES = ["true", "false", "partially-true", "unverified"] as const;
export type Veracity = (typeof VERACITIES)[number];
export type Evidence = { title: string; url: string; snippet: string };
export type Verdict = {
  veracity: Veracity;
  confidence: number;
  explanation: string;
  correctedInfo?: string;
  sources: { name: string; url: string }[];
};

/**
 * Validates the model's JSON. Sources must come from the evidence we supplied, which
 * rules out invented links and unsafe URL schemes.
 */
export function parseVerdict(raw: string, evidence: Evidence[]): Verdict {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no JSON in model reply");
  const data = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;

  const label = String(data.veracity ?? "")
    .toLowerCase()
    .replace(/[\s_]+/g, "-");
  const confidence = Number(data.confidence);
  const explanation = typeof data.explanation === "string" ? data.explanation.trim() : "";
  if (!explanation) throw new Error("model reply has no explanation");

  const byUrl = new Map(evidence.map((e) => [safeHttpUrl(e.url), e]));
  const cited = new Map<string, { name: string; url: string }>();
  for (const s of Array.isArray(data.sources) ? data.sources : []) {
    // Models sometimes list bare links instead of the objects asked for.
    const url = safeHttpUrl(typeof s === "string" ? s : (s as { url?: unknown } | null)?.url);
    const match = url && byUrl.get(url);
    if (match) cited.set(url, { name: match.title, url });
  }

  const veracity = (VERACITIES as readonly string[]).includes(label)
    ? (label as Veracity)
    : "unverified";
  const corrected = typeof data.correctedInfo === "string" ? data.correctedInfo.trim() : "";
  // A verdict that cites none of the evidence is only the model's opinion.
  const grounded = cited.size > 0;
  return {
    veracity: grounded ? veracity : "unverified",
    confidence:
      grounded && Number.isFinite(confidence)
        ? Math.round(Math.min(100, Math.max(0, confidence)))
        : 0,
    explanation: truncate(explanation, 2000),
    correctedInfo: grounded && corrected ? truncate(corrected, 1000) : undefined,
    sources: [...cited.values()].slice(0, 8),
  };
}
