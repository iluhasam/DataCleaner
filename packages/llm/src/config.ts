import { z } from "zod";
import { createOpenAICompatibleProvider } from "./openai-compatible";
import type { LLMProvider } from "./provider";

const EnvSchema = z.object({
  LLM_PROVIDER: z.enum(["openai-compatible", "disabled"]).default("disabled"),
  LLM_BASE_URL: z.string().optional(),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().optional(),
  LLM_TOKEN_BUDGET: z.coerce.number().int().positive().default(100_000),
  LLM_REFERER: z.string().optional(),
  LLM_TITLE: z.string().optional(),
});

export interface LlmSettings {
  /** null when disabled or misconfigured — the app runs fine without LLM. */
  provider: LLMProvider | null;
  tokenBudget: number;
}

export function llmFromEnv(env: NodeJS.ProcessEnv = process.env): LlmSettings {
  const e = EnvSchema.parse(env);
  if (e.LLM_PROVIDER === "disabled" || !e.LLM_BASE_URL || !e.LLM_API_KEY || !e.LLM_MODEL) {
    return { provider: null, tokenBudget: e.LLM_TOKEN_BUDGET };
  }
  return {
    provider: createOpenAICompatibleProvider({
      baseUrl: e.LLM_BASE_URL,
      apiKey: e.LLM_API_KEY,
      model: e.LLM_MODEL,
      referer: e.LLM_REFERER,
      title: e.LLM_TITLE,
    }),
    tokenBudget: e.LLM_TOKEN_BUDGET,
  };
}
