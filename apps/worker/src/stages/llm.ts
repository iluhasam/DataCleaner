import { and, asc, eq, inArray } from "drizzle-orm";
import { diffs, fileColumns, files, issues } from "@adc/db";
import { readAllRows } from "@adc/storage";
import {
  classifyColumns,
  llmFromEnv,
  NORMALIZABLE_TYPES,
  normalizeColumn,
  PII_TYPES,
  PROMPT_VERSION,
  TokenBudget,
  type SemanticType,
} from "@adc/llm";
import { db, storage } from "../clients";
import { pgLlmCache } from "../llm-cache";

const LLM_DETECTOR = "llm-normalize";
const LLM_CODE = "llm_normalize";
const LLM_CONFIDENCE = 0.8; // < 0.95 → never auto-acceptable (non-deterministic)

/**
 * LLM enrichment stage. Runs only with the user's consent and a configured
 * provider. Classifies columns, then normalizes free-text non-PII columns
 * (e.g. cities). PII columns are never sent for value normalization.
 */
export async function runLlm(fileId: string): Promise<void> {
  const { provider, tokenBudget } = llmFromEnv();

  const file = await db.query.files.findFirst({ where: eq(files.id, fileId) });
  if (!file || !file.parsedKey) return;

  // Always clear previous LLM output first (idempotent / consent toggled off).
  await db.delete(diffs).where(and(eq(diffs.fileId, fileId), eq(diffs.detector, LLM_DETECTOR)));
  await db.delete(issues).where(and(eq(issues.fileId, fileId), eq(issues.detector, LLM_DETECTOR)));

  if (!file.llmConsent || !provider) {
    await db.update(files).set({ llmStatus: "skipped" }).where(eq(files.id, fileId));
    return;
  }

  await db.update(files).set({ llmStatus: "running" }).where(eq(files.id, fileId));
  const budget = new TokenBudget(tokenBudget);

  try {
    const cols = await db
      .select()
      .from(fileColumns)
      .where(eq(fileColumns.fileId, fileId))
      .orderBy(asc(fileColumns.position));

    // 1) Classify columns (small samples only).
    const types = await classifyColumns(
      { provider, budget, cache: pgLlmCache },
      cols.map((c) => ({ name: c.name, samples: c.sampleValues.slice(0, 15) })),
    );
    for (const c of cols) {
      const t = types.get(c.name);
      if (t) await db.update(fileColumns).set({ semanticType: t }).where(eq(fileColumns.id, c.id));
    }

    // 2) Normalize free-text, non-PII columns only.
    const targets = cols.filter((c) => {
      const t = types.get(c.name) as SemanticType | undefined;
      return t !== undefined && NORMALIZABLE_TYPES.has(t) && !PII_TYPES.has(t);
    });

    if (targets.length > 0) {
      // LLM owns these columns: drop the deterministic whitespace/case suggestions
      // so a cell never carries two competing fixes.
      const targetNames = targets.map((c) => c.name);
      await db
        .delete(diffs)
        .where(and(eq(diffs.fileId, fileId), eq(diffs.detector, "whitespace"), inArray(diffs.column, targetNames)));
      await db
        .delete(issues)
        .where(and(eq(issues.fileId, fileId), eq(issues.detector, "whitespace"), inArray(issues.column, targetNames)));

      // One NDJSON pass: value -> rowIds per target column.
      const perCol = new Map<string, Map<string, string[]>>(targets.map((c) => [c.name, new Map()]));
      for await (const row of readAllRows(storage, file.parsedKey)) {
        for (const c of targets) {
          const v = row.data[c.name];
          if (v === null || v === undefined || v === "") continue;
          const m = perCol.get(c.name)!;
          const arr = m.get(v);
          if (arr) arr.push(row.rowId);
          else m.set(v, [row.rowId]);
        }
      }

      const diffRows: (typeof diffs.$inferInsert)[] = [];
      const issueRows: (typeof issues.$inferInsert)[] = [];
      for (const c of targets) {
        if (budget.exceeded()) break;
        const m = perCol.get(c.name)!;
        const canon = await normalizeColumn({ provider, budget, cache: pgLlmCache }, c.name, [...m.keys()]);
        for (const [val, newVal] of canon) {
          for (const rowId of m.get(val)!) {
            diffRows.push({
              fileId,
              rowId,
              column: c.name,
              kind: "cell_update",
              oldValue: val,
              newValue: newVal,
              detector: LLM_DETECTOR,
              code: LLM_CODE,
              confidence: LLM_CONFIDENCE,
              reasoning: `ИИ-нормализация значения (${PROMPT_VERSION}).`,
              status: "proposed",
              promptVersion: PROMPT_VERSION,
            });
            issueRows.push({
              fileId,
              detector: LLM_DETECTOR,
              rowId,
              column: c.name,
              code: LLM_CODE,
              severity: "info",
              confidence: LLM_CONFIDENCE,
            });
          }
        }
      }
      if (diffRows.length > 0) await db.insert(diffs).values(diffRows);
      if (issueRows.length > 0) await db.insert(issues).values(issueRows);
    }

    await db
      .update(files)
      .set({ llmStatus: "ready", llmTokensUsed: budget.spent })
      .where(eq(files.id, fileId));
    console.log(`[worker] llm done file=${fileId} tokens=${budget.spent}`);
  } catch (err) {
    await db.update(files).set({ llmStatus: "failed" }).where(eq(files.id, fileId));
    console.error(`[worker] llm failed file=${fileId}: ${err instanceof Error ? err.message : err}`);
  }
}
