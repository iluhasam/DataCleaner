import { eq } from "drizzle-orm";
import { fileColumns, files, jobs, users } from "@adc/db";
import { parseFile } from "@adc/parsing";
import { getBuffer, writeRowsAsNdjson } from "@adc/storage";
import { db, storage } from "../clients";
import { ColumnSampler } from "../profile";
import { NonRetryableError } from "../errors";

const FREE_MAX_ROWS = 30_000;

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

  // Idempotent retry: clear the column profile from a previous attempt
  // (issues/diffs/questions are cleared by the detect stage).
  await db.delete(fileColumns).where(eq(fileColumns.fileId, fileId));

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

  // Free-tier row limit — permanent failure (no retry).
  if (file.userId) {
    const u = await db.select({ plan: users.plan }).from(users).where(eq(users.id, file.userId)).limit(1);
    if ((u[0]?.plan ?? "free") === "free" && result.rowCount > FREE_MAX_ROWS) {
      throw new NonRetryableError(
        `Free-тариф: до ${FREE_MAX_ROWS} строк, в файле ${result.rowCount}. Обновите тариф.`,
      );
    }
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
