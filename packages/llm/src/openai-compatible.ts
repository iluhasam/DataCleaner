import type { FetchLike, LLMProvider, LlmCompletionRequest, LlmCompletionResult } from "./provider";

export interface OpenAICompatibleConfig {
  baseUrl: string; // e.g. https://openrouter.ai/api/v1
  apiKey: string;
  model: string;
  /** Optional attribution headers (OpenRouter uses these). */
  referer?: string;
  title?: string;
  fetchFn?: FetchLike;
}

/**
 * Provider for any OpenAI-compatible /chat/completions endpoint
 * (OpenRouter, Gemini's OpenAI-compat endpoint, OpenAI, local servers).
 * temperature=0 for determinism; requests a JSON object response.
 */
export function createOpenAICompatibleProvider(cfg: OpenAICompatibleConfig): LLMProvider {
  const doFetch = cfg.fetchFn ?? (globalThis.fetch as unknown as FetchLike);
  const url = `${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`;

  return {
    id: "openai-compatible",
    model: cfg.model,
    async complete(req: LlmCompletionRequest): Promise<LlmCompletionResult> {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      };
      if (cfg.referer) headers["HTTP-Referer"] = cfg.referer;
      if (cfg.title) headers["X-Title"] = cfg.title;

      const res = await doFetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: cfg.model,
          temperature: 0,
          max_tokens: req.maxTokens,
          response_format: { type: "json_object" },
          messages: req.messages,
        }),
      });

      if (!res.ok) {
        throw new Error(`LLM HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      }

      const body = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { total_tokens?: number };
      };
      const content = body.choices?.[0]?.message?.content;
      if (typeof content !== "string") throw new Error("LLM response missing content");

      return { content, tokensUsed: body.usage?.total_tokens ?? 0 };
    },
  };
}
