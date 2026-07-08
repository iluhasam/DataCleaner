import type { LLMProvider } from "./provider";
import type { LlmCache } from "./cache";
import { cacheKey } from "./cache";
import type { TokenBudget } from "./budget";
import { completeStructured } from "./structured";
import { buildClassifyMessages, buildNormalizeMessages, PROMPT_VERSION } from "./prompts";
import { ClassifyResponse, NormalizeResponse, type SemanticType } from "./schemas";

const NORMALIZE_BATCH = 200;

export interface TaskCtx {
  provider: LLMProvider;
  budget: TokenBudget;
  cache?: LlmCache;
}

/** Classify columns → map of column name → semantic type. */
export async function classifyColumns(
  ctx: TaskCtx,
  columns: { name: string; samples: string[] }[],
): Promise<Map<string, SemanticType>> {
  const out = new Map<string, SemanticType>();
  if (columns.length === 0) return out;

  const key = cacheKey([
    ctx.provider.model,
    PROMPT_VERSION,
    "classify",
    JSON.stringify(columns.map((c) => [c.name, c.samples.slice(0, 15)])),
  ]);
  const res = await completeStructured({
    provider: ctx.provider,
    budget: ctx.budget,
    schema: ClassifyResponse,
    messages: buildClassifyMessages(columns),
    cache: ctx.cache,
    cacheKey: key,
    maxTokens: 2000,
  });
  if (res) for (const r of res.results) out.set(r.column, r.type);
  return out;
}

/**
 * Normalize a column's unique values. Per-value caching (so "мск" is never re-sent,
 * within or across files) plus batching of the uncached remainder.
 * Returns only values whose canonical form differs from the original.
 */
export async function normalizeColumn(
  ctx: TaskCtx,
  columnName: string,
  uniqueValues: string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const keyFor = (v: string): string =>
    cacheKey([ctx.provider.model, PROMPT_VERSION, "normalize", columnName, v]);

  const uncached: string[] = [];
  for (const v of uniqueValues) {
    const hit = ctx.cache ? await ctx.cache.get(keyFor(v)) : null;
    if (hit !== null) {
      if (hit !== v && hit !== "") result.set(v, hit);
    } else {
      uncached.push(v);
    }
  }

  for (let i = 0; i < uncached.length && !ctx.budget.exceeded(); i += NORMALIZE_BATCH) {
    const batch = uncached.slice(i, i + NORMALIZE_BATCH);
    const res = await completeStructured({
      provider: ctx.provider,
      budget: ctx.budget,
      schema: NormalizeResponse,
      messages: buildNormalizeMessages(columnName, batch),
      maxTokens: Math.max(1500, 80 * batch.length),
    });
    // On failure, do NOT cache (would poison future runs with unchanged values).
    if (res === null) continue;

    const byInput = new Map(res.results.map((r) => [r.input, r.canonical]));
    for (let j = 0; j < batch.length; j++) {
      const v = batch[j]!;
      // Prefer exact input match; fall back to positional (models echo input inconsistently).
      const canon = byInput.get(v) ?? res.results[j]?.canonical ?? v;
      if (ctx.cache) await ctx.cache.set(keyFor(v), canon);
      if (canon !== v && canon !== "") result.set(v, canon);
    }
  }
  return result;
}
