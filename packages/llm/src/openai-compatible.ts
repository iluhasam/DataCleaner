import type { FetchLike, LLMProvider, LlmCompletionRequest, LlmCompletionResult } from "./provider";

export interface OpenAICompatibleConfig {
  baseUrl: string; // e.g. https://openrouter.ai/api/v1
  apiKey: string;
  model: string;
  /** Optional attribution headers (OpenRouter uses these). */
  referer?: string;
  title?: string;
  fetchFn?: FetchLike;
  /** Retries on transient rate-limits (429). */
  maxRetries?: number;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

interface ChatBody {
  choices?: { message?: { content?: string } }[];
  usage?: { total_tokens?: number };
  error?: { code?: number; message?: string; metadata?: { retry_after_seconds?: number } };
}

/**
 * Provider for any OpenAI-compatible /chat/completions endpoint
 * (OpenRouter, Gemini's OpenAI-compat endpoint, OpenAI, local servers).
 * temperature=0 for determinism; requests a JSON object response.
 * Retries transient 429 rate-limits (common on free models) with backoff.
 */
export function createOpenAICompatibleProvider(cfg: OpenAICompatibleConfig): LLMProvider {
  const doFetch = cfg.fetchFn ?? (globalThis.fetch as unknown as FetchLike);
  const url = `${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const maxRetries = cfg.maxRetries ?? 3;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg.apiKey}`,
  };
  if (cfg.referer) headers["HTTP-Referer"] = cfg.referer;
  if (cfg.title) headers["X-Title"] = cfg.title;

  return {
    id: "openai-compatible",
    model: cfg.model,
    async complete(req: LlmCompletionRequest): Promise<LlmCompletionResult> {
      const payload = JSON.stringify({
        model: cfg.model,
        temperature: 0,
        max_tokens: req.maxTokens,
        response_format: { type: "json_object" },
        messages: req.messages,
      });

      for (let attempt = 0; ; attempt++) {
        const res = await doFetch(url, { method: "POST", headers, body: payload });

        // OpenRouter may signal errors via HTTP status or an `error` field in a 200 body.
        let body: ChatBody | null = null;
        if (res.ok) {
          body = (await res.json()) as ChatBody;
          const content = body.choices?.[0]?.message?.content;
          if (typeof content === "string" && !body.error) {
            return { content, tokensUsed: body.usage?.total_tokens ?? 0 };
          }
        }

        const status = res.status;
        const errCode = body?.error?.code;
        const isRateLimit = status === 429 || errCode === 429;
        if (isRateLimit && attempt < maxRetries) {
          const retryAfter = body?.error?.metadata?.retry_after_seconds;
          const waitMs = Math.min((retryAfter ?? 2 ** attempt * 2) * 1000, 20_000);
          await sleep(waitMs);
          continue;
        }

        const detail = body?.error?.message ?? (res.ok ? "missing content" : await res.text());
        throw new Error(`LLM error (status ${status}): ${String(detail).slice(0, 300)}`);
      }
    },
  };
}
