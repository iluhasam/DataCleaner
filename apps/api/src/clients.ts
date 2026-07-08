import { createDb } from "@adc/db";
import { createStorage } from "@adc/storage";
import { Queue } from "bullmq";
import { env, storageEndpoint } from "./env";

/** Shared singletons for the API process. */

export const { db, sql } = createDb(env.DATABASE_URL);

export const storage = createStorage({
  endpoint: storageEndpoint,
  accessKeyId: env.MINIO_ROOT_USER,
  secretAccessKey: env.MINIO_ROOT_PASSWORD,
  bucket: env.MINIO_BUCKET,
});

export const PARSE_QUEUE = "parse";
export const DETECT_QUEUE = "detect";
export const EXPORT_QUEUE = "export";

const queueConnection = { host: env.REDIS_HOST, port: env.REDIS_PORT };

export const parseQueue = new Queue(PARSE_QUEUE, { connection: queueConnection });
export const detectQueue = new Queue(DETECT_QUEUE, { connection: queueConnection });
export const exportQueue = new Queue(EXPORT_QUEUE, { connection: queueConnection });
