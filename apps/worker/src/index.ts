import { Worker, type ConnectionOptions } from "bullmq";
import { eq } from "drizzle-orm";
import { files, jobs } from "@adc/db";
import { db } from "./clients";
import { env } from "./env";
import { runParse } from "./stages/parse";
import { runDetect } from "./stages/detect";
import { runExport } from "./stages/export";

const connection: ConnectionOptions = { host: env.REDIS_HOST, port: env.REDIS_PORT };
const PARSE_QUEUE = "parse";
const DETECT_QUEUE = "detect";
const EXPORT_QUEUE = "export";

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
    await runParse(jobId, fileId);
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
  await Promise.all([worker.close(), detectWorker.close(), exportWorker.close()]);
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
