import { eq, lt } from "drizzle-orm";
import {
  columnAnswers,
  columnQuestions,
  diffs,
  fileColumns,
  files,
  issues,
  jobs,
} from "@adc/db";
import { deleteObject } from "@adc/storage";
import { db, storage } from "../clients";

/**
 * Retention: permanently delete files (and everything derived) older than the TTL.
 * Object storage first, then DB rows. Privacy requirement — logs carry ids only.
 */
export async function runCleanup(ttlDays: number): Promise<number> {
  const cutoff = new Date(Date.now() - ttlDays * 24 * 60 * 60 * 1000);
  const stale = await db.select().from(files).where(lt(files.createdAt, cutoff));

  for (const f of stale) {
    for (const key of [f.sourceKey, f.parsedKey, f.cleanFileKey, f.reportKey]) {
      if (key) await deleteObject(storage, key).catch(() => {});
    }
    await db.delete(diffs).where(eq(diffs.fileId, f.id));
    await db.delete(issues).where(eq(issues.fileId, f.id));
    await db.delete(columnQuestions).where(eq(columnQuestions.fileId, f.id));
    await db.delete(columnAnswers).where(eq(columnAnswers.fileId, f.id));
    await db.delete(fileColumns).where(eq(fileColumns.fileId, f.id));
    await db.delete(files).where(eq(files.id, f.id));
    await db.delete(jobs).where(eq(jobs.id, f.jobId));
  }
  return stale.length;
}
