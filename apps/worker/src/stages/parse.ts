import { eq } from "drizzle-orm";
import { diffs, fileColumns, files, issues, jobs } from "@adc/db";
import { parseFile } from "@adc/parsing";
import { getBuffer, writeRowsAsNdjson } from "@adc/storage";
import { db, storage } from "../clients";
import { ColumnSampler } from "../profile";

/**
 * parse + profile stages: download the immutable source, parse it into canonical
 * NDJSON in object storage (with pagination checkpoints), and record the column
 * profile. Progress is reported coarsely via a 1s ticker. Never logs cell values.
 */
export async function runParse(jobId: string, fileId: string): Promise<void> {
  await db
    .update(jobs)
    .set({ status: "running", stage: "parse", updatedAt: new Date() })
    .where(eq(jobs.id, jobId));

  // Idempotent retry: clear any derived data from a previous attempt.
  await db.delete(fileColumns).where(eq(fileColumns.fileId, fileId));
  await db.delete(issues).where(eq(issues.fileId, fileId));
  await db.delete(diffs).where(eq(diffs.fileId, fileId));

  const file = await db.query.files.findFirst({ where: eq(files.id, fileId) });
  if (!file) throw new Error(`file row ${fileId} not found`);

  const buffer = await getBuffer(storage, file.sourceKey);
  const { meta, rows } = await parseFile({ format: file.format, buffer });

  const sampler = new ColumnSampler(meta.columns);
  const parsedKey = `parsed/${fileId}.ndjson`;

  let processed = 0;
  const ticker = setInterval(() => {
    void db.update(jobs).set({ processedRows: processed }).where(eq(jobs.id, jobId)).catch(() => {});
  }, 1000);

  let result;
  try {
    result = await writeRowsAsNdjson(storage, parsedKey, rows, {
      onRow: (row) => {
        sampler.add(row.data);
        processed++;
      },
    });
  } finally {
    clearInterval(ticker);
  }

  await db.update(jobs).set({ stage: "profile", updatedAt: new Date() }).where(eq(jobs.id, jobId));

  const cols = sampler.toColumns();
  if (cols.length > 0) {
    await db.insert(fileColumns).values(cols.map((c) => ({ fileId, ...c })));
  }

  await db
    .update(files)
    .set({
      parsedKey,
      encoding: meta.encoding,
      delimiter: meta.delimiter,
      sheetName: meta.sheetName,
      headerRowIndex: meta.headerRowIndex,
      rowCount: result.rowCount,
      indexCheckpoints: result.checkpoints,
      warnings: meta.warnings,
    })
    .where(eq(files.id, fileId));

  await db
    .update(jobs)
    .set({
      stage: "profile",
      processedRows: result.rowCount,
      totalRows: result.rowCount,
      updatedAt: new Date(),
    })
    .where(eq(jobs.id, jobId));
}
