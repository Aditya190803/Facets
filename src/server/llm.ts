/** OpenAI-compatible chat completions. Defaults to OpenCode Zen "Big Pickle". */

const DEFAULT_BASE = "https://opencode.ai/zen/v1";
const DEFAULT_MODEL = "big-pickle";
const TIMEOUT_MS = 60_000;

export function llmConfigured(): boolean {
  return Boolean(process.env.OPENCODE_API_KEY?.trim());
}

export async function chat(system: string, user: string): Promise<string> {
  const apiKey = process.env.OPENCODE_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENCODE_API_KEY is not set");
  const base = (process.env.OPENCODE_ZEN_BASE_URL?.trim() || DEFAULT_BASE).replace(/\/$/, "");

  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.BIGPICKLE_MODEL?.trim() || DEFAULT_MODEL,
      temperature: 0.1,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}: ${(await res.text()).slice(0, 300)}`);

  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("LLM returned an empty response");
  return content;
}
