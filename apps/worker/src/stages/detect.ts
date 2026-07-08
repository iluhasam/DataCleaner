import { asc, eq } from "drizzle-orm";
import { columnAnswers, columnQuestions, diffs, fileColumns, files, issues, jobs } from "@adc/db";
import { readAllRows } from "@adc/storage";
import { ALL_DETECTORS, runDetectors } from "@adc/detectors";
import type { ColumnAnswer } from "@adc/shared";
import { db, storage } from "../clients";
import { runLlm } from "./llm";

const INSERT_BATCH = 1000;

async function insertBatched<T>(rows: T[], insert: (batch: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += INSERT_BATCH) {
    await insert(rows.slice(i, i + INSERT_BATCH));
  }
}

/**
 * detect + suggest stages: stream canonical rows, run all detectors in one pass
 * (feeding in prior user answers), persist findings as issues + proposed diffs,
 * and record any open questions. Idempotent — safe to re-run (redetect).
 */
export async function runDetect(jobId: string, fileId: string): Promise<void> {
  await db
    .update(jobs)
    .set({ status: "running", stage: "detect", failureReason: null, updatedAt: new Date() })
    .where(eq(jobs.id, jobId));

  const file = await db.query.files.findFirst({ where: eq(files.id, fileId) });
  if (!file || !file.parsedKey) throw new Error(`parsed file ${fileId} not ready`);

  // Clear previous derived detection data (idempotent re-run).
  await db.delete(issues).where(eq(issues.fileId, fileId));
  await db.delete(diffs).where(eq(diffs.fileId, fileId));
  await db.delete(columnQuestions).where(eq(columnQuestions.fileId, fileId));

  const columns = await db
    .select()
    .from(fileColumns)
    .where(eq(fileColumns.fileId, fileId))
    .orderBy(asc(fileColumns.position));

  const answerRows = await db.select().from(columnAnswers).where(eq(columnAnswers.fileId, fileId));
  const answers: ColumnAnswer[] = answerRows.map((a) => ({
    column: a.column,
    code: a.code,
    value: a.value,
  }));

  const ctx = {
    columns: columns.map((c) => ({
      position: c.position,
      name: c.name,
      inferredType: c.inferredType,
      sampleValues: c.sampleValues,
      nonEmptyCount: c.nonEmptyCount,
      semanticType: c.semanticType,
    })),
    answers,
  };

  const { findings, questions } = await runDetectors(
    ALL_DETECTORS,
    ctx,
    readAllRows(storage, file.parsedKey),
  );

  await db.update(jobs).set({ stage: "suggest", updatedAt: new Date() }).where(eq(jobs.id, jobId));

  const issueRows = findings.map((f) => ({
    fileId,
    detector: f.detector,
    rowId: f.rowId,
    column: f.column,
    code: f.code,
    severity: f.severity,
    confidence: f.confidence,
  }));
  const diffRows = findings
    .filter((f) => f.fix !== null)
    .map((f) => ({
      fileId,
      rowId: f.rowId,
      column: f.column,
      kind: f.fix!.kind,
      oldValue: f.fix!.oldValue,
      newValue: f.fix!.newValue,
      detector: f.detector,
      code: f.code,
      confidence: f.confidence,
      reasoning: f.reasoning,
      status: "proposed" as const,
    }));

  if (issueRows.length > 0) await insertBatched(issueRows, (b) => db.insert(issues).values(b));
  if (diffRows.length > 0) await insertBatched(diffRows, (b) => db.insert(diffs).values(b));
  if (questions.length > 0) {
    await db.insert(columnQuestions).values(questions.map((q) => ({ fileId, ...q })));
  }

  await db
    .update(jobs)
    .set({ status: "completed", stage: "suggest", updatedAt: new Date() })
    .where(eq(jobs.id, jobId));

  console.log(
    `[worker] detect done job=${jobId} issues=${issueRows.length} diffs=${diffRows.length} questions=${questions.length}`,
  );

  // LLM enrichment runs after the deterministic result is already visible.
  await runLlm(fileId);
}
