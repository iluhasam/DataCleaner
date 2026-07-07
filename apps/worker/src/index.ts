import { Queue, Worker, type ConnectionOptions } from "bullmq";
import { env } from "./env";

/**
 * Iteration 0: prove the worker boots, connects to Redis, and processes a job.
 * The real pipeline queues (parse → profile → detect → ...) arrive in later iterations.
 */
const connection: ConnectionOptions = {
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
};

const PING_QUEUE = "ping";

const worker = new Worker(
  PING_QUEUE,
  async (job) => {
    // Never log cell values in real jobs — only ids/metadata. Here it's a static ping.
    console.log(`[worker] processed ${PING_QUEUE} job ${job.id}`);
    return { ok: true };
  },
  { connection },
);

worker.on("ready", () => console.log("[worker] ready, connected to Redis"));
worker.on("failed", (job, err) =>
  console.error(`[worker] job ${job?.id} failed: ${err.message}`),
);

// Self-test on boot: enqueue one ping so `docker compose up` shows end-to-end wiring.
const queue = new Queue(PING_QUEUE, { connection });
await queue.add("boot-ping", { at: new Date().toISOString() });

const shutdown = async (signal: string): Promise<void> => {
  console.log(`[worker] ${signal} received, closing`);
  await worker.close();
  await queue.close();
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
