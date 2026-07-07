import { createDb } from "@adc/db";
import { createStorage } from "@adc/storage";
import { env, storageEndpoint } from "./env";

export const { db } = createDb(env.DATABASE_URL);

export const storage = createStorage({
  endpoint: storageEndpoint,
  accessKeyId: env.MINIO_ROOT_USER,
  secretAccessKey: env.MINIO_ROOT_PASSWORD,
  bucket: env.MINIO_BUCKET,
});
