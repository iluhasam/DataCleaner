import { Worker, type ConnectionOptions } from "bullmq";
import { eq } from "drizzle-orm";
import { jobs } from "@adc/db";
import { db } from "./clients";
import { env } from "./env";
import { runParse } from "./stages/parse";

const connection: ConnectionOptions = { host: env.REDIS_HOST, port: env.REDIS_PORT };
const PARSE_QUEUE = "parse";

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
  },
  { connection, concurrency: 2 },
);

worker.on("ready", () => console.log("[worker] ready, connected to Redis"));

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
  await worker.close();
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
