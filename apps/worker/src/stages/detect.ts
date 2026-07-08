import { asc, eq } from "drizzle-orm";
import { diffs, fileColumns, files, issues, jobs } from "@adc/db";
import { readAllRows } from "@adc/storage";
import { ALL_DETECTORS, runDetectors } from "@adc/detectors";
import type { Finding } from "@adc/shared";
import { db, storage } from "../clients";

const INSERT_BATCH = 1000;

async function insertBatched<T>(rows: T[], insert: (batch: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += INSERT_BATCH) {
    await insert(rows.slice(i, i + INSERT_BATCH));
  }
}

/**
 * detect + suggest stages: stream canonical rows, run all detectors in one pass,
 * persist every finding as an issue and every fix as a proposed diff. Marks the
 * job completed. Never logs cell values.
 */
export async function runDetect(jobId: string, fileId: string): Promise<void> {
  await db.update(jobs).set({ stage: "detect", updatedAt: new Date() }).where(eq(jobs.id, jobId));

  const file = await db.query.files.findFirst({ where: eq(files.id, fileId) });
  if (!file || !file.parsedKey) throw new Error(`parsed file ${fileId} not ready`);

  const columns = await db
    .select()
    .from(fileColumns)
    .where(eq(fileColumns.fileId, fileId))
    .orderBy(asc(fileColumns.position));

  const ctx = {
    columns: columns.map((c) => ({
      position: c.position,
      name: c.name,
      inferredType: c.inferredType,
      sampleValues: c.sampleValues,
      nonEmptyCount: c.nonEmptyCount,
    })),
  };

  const findings: Finding[] = await runDetectors(ALL_DETECTORS, ctx, readAllRows(storage, file.parsedKey));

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

  await db
    .update(jobs)
    .set({ status: "completed", stage: "suggest", updatedAt: new Date() })
    .where(eq(jobs.id, jobId));

  console.log(`[worker] detect done job=${jobId} issues=${issueRows.length} diffs=${diffRows.length}`);
}
