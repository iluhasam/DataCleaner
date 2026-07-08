import type { z } from "zod";
import type { LLMProvider, LlmMessage } from "./provider";
import type { LlmCache } from "./cache";
import type { TokenBudget } from "./budget";

/** Strips ```json fences some models add, then parses + validates. */
function tryParse<T>(raw: string, schema: z.ZodType<T>): T | null {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    const parsed = schema.safeParse(JSON.parse(cleaned));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export interface StructuredOptions<T> {
  provider: LLMProvider;
  budget: TokenBudget;
  schema: z.ZodType<T>;
  messages: LlmMessage[];
  maxTokens?: number;
  cache?: LlmCache;
  cacheKey?: string;
}

/**
 * One structured LLM call: cache → provider (temperature 0) → parse+validate.
 * On invalid output: retry once with a nudge; then fall back to `null` (never throws
 * to the caller for content issues). Respects the token budget.
 */
export async function completeStructured<T>(opts: StructuredOptions<T>): Promise<T | null> {
  const { provider, budget, schema, cache, cacheKey } = opts;

  if (cache && cacheKey) {
    const hit = await cache.get(cacheKey);
    if (hit !== null) {
      const parsed = tryParse(hit, schema);
      if (parsed !== null) return parsed;
    }
  }

  let messages = opts.messages;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (budget.exceeded()) return null;

    let content: string;
    let tokensUsed: number;
    try {
      const res = await provider.complete({ messages, maxTokens: opts.maxTokens });
      content = res.content;
      tokensUsed = res.tokensUsed;
    } catch (err) {
      console.error(`[llm] call failed: ${err instanceof Error ? err.message : String(err)}`);
      return null; // network / provider error → graceful fallback
    }
    budget.add(tokensUsed);

    const parsed = tryParse(content, schema);
    if (parsed !== null) {
      if (cache && cacheKey) await cache.set(cacheKey, content);
      return parsed;
    }
    messages = [
      ...messages,
      { role: "user", content: "Верни строго валидный JSON по требуемой схеме, без другого текста." },
    ];
  }
  return null;
}
