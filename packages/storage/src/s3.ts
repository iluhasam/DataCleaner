import { Readable } from "node:stream";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";

export interface S3Config {
  endpoint: string; // e.g. http://minio:9000
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export interface Storage {
  client: S3Client;
  bucket: string;
}

export function createStorage(cfg: S3Config): Storage {
  const client = new S3Client({
    region: "us-east-1", // MinIO ignores region, but the SDK requires one.
    endpoint: cfg.endpoint,
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
    forcePathStyle: true, // required for MinIO
  });
  return { client, bucket: cfg.bucket };
}

/** Idempotently ensures the bucket exists (called once on boot). */
export async function ensureBucket(s: Storage): Promise<void> {
  try {
    await s.client.send(new HeadBucketCommand({ Bucket: s.bucket }));
  } catch {
    await s.client.send(new CreateBucketCommand({ Bucket: s.bucket }));
  }
}

export async function putStream(
  s: Storage,
  key: string,
  body: Readable | Buffer,
  contentType?: string,
): Promise<void> {
  await s.client.send(
    new PutObjectCommand({ Bucket: s.bucket, Key: key, Body: body, ContentType: contentType }),
  );
}

export async function putUpload(
  s: Storage,
  key: string,
  body: Readable,
  contentType?: string,
): Promise<void> {
  const upload = new Upload({
    client: s.client,
    params: { Bucket: s.bucket, Key: key, Body: body, ContentType: contentType },
  });
  await upload.done();
}

export async function deleteObject(s: Storage, key: string): Promise<void> {
  await s.client.send(new DeleteObjectCommand({ Bucket: s.bucket, Key: key }));
}

export async function getObjectStream(s: Storage, key: string): Promise<Readable> {
  const res = await s.client.send(new GetObjectCommand({ Bucket: s.bucket, Key: key }));
  return res.Body as Readable;
}

export async function getBuffer(s: Storage, key: string): Promise<Buffer> {
  const res = await s.client.send(new GetObjectCommand({ Bucket: s.bucket, Key: key }));
  const stream = res.Body as Readable;
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

/** Range GET [start, end] inclusive. `end` omitted reads to EOF. */
export async function getRange(
  s: Storage,
  key: string,
  start: number,
  end?: number,
): Promise<Buffer> {
  const range = `bytes=${start}-${end ?? ""}`;
  const res = await s.client.send(
    new GetObjectCommand({ Bucket: s.bucket, Key: key, Range: range }),
  );
  const stream = res.Body as Readable;
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}
