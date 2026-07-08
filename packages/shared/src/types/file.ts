import { z } from "zod";

/** Logical type inferred for a column at profile time (display-only heuristic, not a fix). */
export const InferredType = z.enum(["string", "number", "date", "email", "phone", "unknown"]);
export type InferredType = z.infer<typeof InferredType>;

/** A non-fatal note surfaced to the user (Excel serial dates, scientific-notation phones, ...). */
export const FileWarning = z.object({
  code: z.string(),
  message: z.string(),
  column: z.string().nullable().default(null),
});
export type FileWarning = z.infer<typeof FileWarning>;

/** Per-column profile shown above the table. */
export const FileColumn = z.object({
  position: z.number().int().nonnegative(),
  name: z.string(),
  inferredType: InferredType,
  sampleValues: z.array(z.string()),
  nonEmptyCount: z.number().int().nonnegative(),
  /** LLM semantic classification (Iteration 4); null until classified. */
  semanticType: z.string().nullable().default(null),
});
export type FileColumn = z.infer<typeof FileColumn>;

export const LlmStatus = z.enum(["idle", "running", "ready", "skipped", "failed"]);
export type LlmStatus = z.infer<typeof LlmStatus>;

export const FileFormat = z.enum(["csv", "xlsx"]);
export type FileFormat = z.infer<typeof FileFormat>;

/** Metadata for an uploaded file. Cell data itself lives in object storage (NDJSON), not here. */
export const FileMeta = z.object({
  id: z.string().uuid(),
  jobId: z.string().uuid(),
  originalFilename: z.string(),
  format: FileFormat,
  sizeBytes: z.number().int().nonnegative(),
  encoding: z.string().nullable(),
  delimiter: z.string().nullable(),
  sheetName: z.string().nullable(),
  headerRowIndex: z.number().int().nonnegative().nullable(),
  rowCount: z.number().int().nonnegative().nullable(),
  warnings: z.array(FileWarning),
  llmConsent: z.boolean(),
  llmStatus: LlmStatus,
  llmTokensUsed: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});
export type FileMeta = z.infer<typeof FileMeta>;

/** GET /files/:id/profile — everything the table header needs. */
export const FileProfile = z.object({
  file: FileMeta,
  columns: z.array(FileColumn),
});
export type FileProfile = z.infer<typeof FileProfile>;

/** One data row as sent to the client. `data` maps column name -> cell (string | null). */
export const RowRecord = z.object({
  rowId: z.string(),
  index: z.number().int().nonnegative(),
  data: z.record(z.string(), z.string().nullable()),
});
export type RowRecord = z.infer<typeof RowRecord>;

/** GET /files/:id/rows?offset&limit — a page of rows for the virtualized table. */
export const RowsPage = z.object({
  rows: z.array(RowRecord),
  offset: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});
export type RowsPage = z.infer<typeof RowsPage>;

/** POST /files response + GET /jobs/:id progress. */
export const UploadResponse = z.object({
  jobId: z.string().uuid(),
  fileId: z.string().uuid(),
});
export type UploadResponse = z.infer<typeof UploadResponse>;

/** POST /files/:id/consent — enable/disable the LLM enrichment layer. */
export const ConsentRequest = z.object({ consent: z.boolean() });
export type ConsentRequest = z.infer<typeof ConsentRequest>;

export const JobProgress = z.object({
  jobId: z.string().uuid(),
  fileId: z.string().uuid().nullable(),
  status: z.enum(["pending", "running", "completed", "failed"]),
  stage: z
    .enum(["upload", "parse", "profile", "detect", "suggest", "review", "apply", "export"])
    .nullable(),
  processedRows: z.number().int().nonnegative().nullable(),
  totalRows: z.number().int().nonnegative().nullable(),
  failureReason: z.string().nullable(),
});
export type JobProgress = z.infer<typeof JobProgress>;
