import { Queue, Worker, type ConnectionOptions } from "bullmq";
import { eq } from "drizzle-orm";
import { files, jobs } from "@adc/db";
import { db } from "./clients";
import { env } from "./env";
import { runParse } from "./stages/parse";
import { runDetect } from "./stages/detect";
import { runExport } from "./stages/export";
import { runCleanup } from "./stages/cleanup";
import { NonRetryableError } from "./errors";

const connection: ConnectionOptions = { host: env.REDIS_HOST, port: env.REDIS_PORT };
const PARSE_QUEUE = "parse";
const DETECT_QUEUE = "detect";
const EXPORT_QUEUE = "export";
const CLEANUP_QUEUE = "cleanup";

interface ParseJobData {
  jobId: string;
  fileId: string;
}

/** Maps internal errors to a message safe (no PII) and understandable for the user. */
function humanReason(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/not found/i.test(msg)) return "Внутренняя ошибка: файл не найден.";
  if (/encoding|parse|xlsx|csv/i.test(msg)) {
    return "Не удалось прочитать файл — проверьте формат и кодировку.";
  }
  return "Не удалось обработать файл.";
}

const worker = new Worker<ParseJobData>(
  PARSE_QUEUE,
  async (job) => {
    const { jobId, fileId } = job.data;
    // Log ids only — never cell values.
    console.log(`[worker] parse start job=${jobId} file=${fileId} attempt=${job.attemptsMade + 1}`);
    try {
      await runParse(jobId, fileId);
    } catch (err) {
      if (err instanceof NonRetryableError) {
        await db
          .update(jobs)
          .set({ status: "failed", failureReason: err.message, updatedAt: new Date() })
          .where(eq(jobs.id, jobId));
        console.log(`[worker] job ${jobId} failed permanently: ${err.message}`);
        return;
      }
      throw err;
    }
    console.log(`[worker] parse done job=${jobId}`);
    await runDetect(jobId, fileId);
  },
  { connection, concurrency: 2 },
);

// Re-detect only (after the user answers a question or picks a fuzzy key) — no re-parse.
const detectWorker = new Worker<{ fileId: string }>(
  DETECT_QUEUE,
  async (job) => {
    const { fileId } = job.data;
    const file = await db.query.files.findFirst({ where: eq(files.id, fileId) });
    if (!file) throw new Error(`file ${fileId} not found`);
    console.log(`[worker] redetect start file=${fileId}`);
    await runDetect(file.jobId, fileId);
  },
  { connection, concurrency: 2 },
);
detectWorker.on("failed", (job, err) =>
  console.error(`[worker] redetect job ${job?.id} failed: ${err.message}`),
);

const exportWorker = new Worker<{ fileId: string }>(
  EXPORT_QUEUE,
  async (job) => {
    console.log(`[worker] export start file=${job.data.fileId}`);
    await runExport(job.data.fileId);
  },
  { connection, concurrency: 2 },
);

// Retention: schedule a daily cleanup (repeatable, survives restarts via Redis).
const cleanupQueue = new Queue(CLEANUP_QUEUE, { connection });
void cleanupQueue.add(
  "daily",
  {},
  { repeat: { every: 24 * 60 * 60 * 1000 }, jobId: "daily-cleanup", removeOnComplete: true },
);
const cleanupWorker = new Worker(
  CLEANUP_QUEUE,
  async () => {
    const n = await runCleanup(env.FILE_TTL_DAYS);
    console.log(`[worker] cleanup removed ${n} expired file(s)`);
  },
  { connection },
);
cleanupWorker.on("failed", (job, err) =>
  console.error(`[worker] cleanup job ${job?.id} failed: ${err.message}`),
);

worker.on("ready", () => console.log("[worker] ready, connected to Redis"));
exportWorker.on("failed", (job, err) =>
  console.error(`[worker] export job ${job?.id} failed: ${err.message}`),
);

worker.on("failed", async (job, err) => {
  const attempts = job?.opts.attempts ?? 1;
  const isFinal = (job?.attemptsMade ?? 0) >= attempts;
  console.error(`[worker] job ${job?.id} failed (final=${isFinal}): ${err.message}`);
  if (job && isFinal) {
    await db
      .update(jobs)
      .set({ status: "failed", failureReason: humanReason(err), updatedAt: new Date() })
      .where(eq(jobs.id, job.data.jobId))
      .catch((e) => console.error(`[worker] could not mark job failed: ${e}`));
  }
});

const shutdown = async (signal: string): Promise<void> => {
  console.log(`[worker] ${signal} received, closing`);
  await Promise.all([
    worker.close(),
    detectWorker.close(),
    exportWorker.close(),
    cleanupWorker.close(),
  ]);
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
