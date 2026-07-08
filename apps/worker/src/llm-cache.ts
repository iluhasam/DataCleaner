import { eq } from "drizzle-orm";
import { llmCache } from "@adc/db";
import type { LlmCache } from "@adc/llm";
import { db } from "./clients";

/** Durable LLM response cache backed by Postgres (same value never re-sent). */
export const pgLlmCache: LlmCache = {
  async get(key) {
    const rows = await db.select().from(llmCache).where(eq(llmCache.key, key)).limit(1);
    return rows[0]?.value ?? null;
  },
  async set(key, value) {
    await db.insert(llmCache).values({ key, value }).onConflictDoNothing();
  },
};
