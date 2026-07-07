import { integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { FileWarning } from "@adc/shared";
import type { Checkpoint } from "@adc/storage";

export const jobStatus = pgEnum("job_status", ["pending", "running", "completed", "failed"]);

export const pipelineStage = pgEnum("pipeline_stage", [
  "upload",
  "parse",
  "profile",
  "detect",
  "suggest",
  "review",
  "apply",
  "export",
]);

export const fileFormat = pgEnum("file_format", ["csv", "xlsx"]);

export const inferredType = pgEnum("inferred_type", [
  "string",
  "number",
  "date",
  "email",
  "phone",
  "unknown",
]);

export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  fileId: uuid("file_id"),
  status: jobStatus("status").notNull().default("pending"),
  stage: pipelineStage("stage"),
  processedRows: integer("processed_rows"),
  totalRows: integer("total_rows"),
  failureReason: text("failure_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const files = pgTable("files", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id").notNull(),
  originalFilename: text("original_filename").notNull(),
  format: fileFormat("format").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  /** Immutable raw upload in object storage. */
  sourceKey: text("source_key").notNull(),
  /** Canonical parsed rows (NDJSON); null until the parse stage completes. */
  parsedKey: text("parsed_key"),
  encoding: text("encoding"),
  delimiter: text("delimiter"),
  sheetName: text("sheet_name"),
  headerRowIndex: integer("header_row_index"),
  rowCount: integer("row_count"),
  indexCheckpoints: jsonb("index_checkpoints").$type<Checkpoint[]>().notNull().default([]),
  warnings: jsonb("warnings").$type<FileWarning[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const fileColumns = pgTable("file_columns", {
  id: uuid("id").primaryKey().defaultRandom(),
  fileId: uuid("file_id").notNull(),
  position: integer("position").notNull(),
  name: text("name").notNull(),
  inferredType: inferredType("inferred_type").notNull(),
  sampleValues: jsonb("sample_values").$type<string[]>().notNull().default([]),
  nonEmptyCount: integer("non_empty_count").notNull().default(0),
});
