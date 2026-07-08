import { once } from "node:events";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import { Upload } from "@aws-sdk/lib-storage";
import type { RowRecord } from "@adc/shared";
import type { ParsedRow } from "@adc/parsing";
import { getObjectStream, getRange, type Storage } from "./s3";

/** A pagination anchor: byte offset of the line where `rowIndex` begins. */
export interface Checkpoint {
  rowIndex: number;
  byteOffset: number;
}

export interface NdjsonWriteResult {
  rowCount: number;
  byteLength: number;
  checkpoints: Checkpoint[];
}

export interface WriteOptions {
  /** Emit a checkpoint every N rows (bounds how far a page read must scan). */
  checkpointEvery?: number;
  /** Side-channel for the caller to sample values / update progress as rows flow. */
  onRow?: (row: ParsedRow) => void;
}

/**
 * Streams rows to `key` as NDJSON, one JSON object per line, while recording
 * byte-offset checkpoints for pagination. Never buffers the whole file.
 */
export async function writeRowsAsNdjson(
  s: Storage,
  key: string,
  rows: AsyncIterable<ParsedRow>,
  opts: WriteOptions = {},
): Promise<NdjsonWriteResult> {
  const every = opts.checkpointEvery ?? 200;
  const pass = new PassThrough();
  const upload = new Upload({
    client: s.client,
    params: { Bucket: s.bucket, Key: key, Body: pass, ContentType: "application/x-ndjson" },
  });
  const uploadDone = upload.done();

  let rowCount = 0;
  let byteOffset = 0;
  const checkpoints: Checkpoint[] = [];

  try {
    for await (const row of rows) {
      if (rowCount % every === 0) checkpoints.push({ rowIndex: rowCount, byteOffset });
      const line = `${JSON.stringify({ rowId: row.rowId, i: row.index, data: row.data })}\n`;
      const buf = Buffer.from(line, "utf8");
      if (!pass.write(buf)) await once(pass, "drain");
      byteOffset += buf.byteLength;
      rowCount++;
      opts.onRow?.(row);
    }
    pass.end();
    await uploadDone;
  } catch (err) {
    pass.destroy();
    throw err;
  }

  return { rowCount, byteLength: byteOffset, checkpoints };
}

/** Streams every row of an NDJSON artifact, one at a time (for detectors / export). */
export async function* readAllRows(s: Storage, key: string): AsyncGenerator<RowRecord> {
  const stream = await getObjectStream(s, key);
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  for await (const line of rl) {
    if (line === "") continue;
    const p = JSON.parse(line) as { rowId: string; i: number; data: Record<string, string | null> };
    yield { rowId: p.rowId, index: p.i, data: p.data };
  }
}

export interface ReadPageArgs {
  offset: number;
  limit: number;
  checkpoints: Checkpoint[];
  totalRows: number;
}

/**
 * Reads a page of rows via a bounded range-GET: seek to the nearest checkpoint
 * at/below `offset`, fetch up to the checkpoint past `offset+limit`, then slice.
 */
export async function readNdjsonPage(
  s: Storage,
  key: string,
  { offset, limit, checkpoints, totalRows }: ReadPageArgs,
): Promise<RowRecord[]> {
  if (totalRows === 0 || offset >= totalRows || limit <= 0) return [];

  const sorted = [...checkpoints].sort((a, b) => a.rowIndex - b.rowIndex);
  const start =
    [...sorted].reverse().find((c) => c.rowIndex <= offset) ?? { rowIndex: 0, byteOffset: 0 };
  const end = sorted.find((c) => c.rowIndex >= offset + limit);

  const buf = await getRange(s, key, start.byteOffset, end ? end.byteOffset - 1 : undefined);
  const text = buf.toString("utf8");

  const out: RowRecord[] = [];
  let rowIndex = start.rowIndex;
  for (const line of text.split("\n")) {
    if (line === "") continue;
    if (rowIndex >= offset && rowIndex < offset + limit) {
      const parsed = JSON.parse(line) as { rowId: string; i: number; data: Record<string, string | null> };
      out.push({ rowId: parsed.rowId, index: parsed.i, data: parsed.data });
    }
    rowIndex++;
    if (rowIndex >= offset + limit) break;
  }
  return out;
}
