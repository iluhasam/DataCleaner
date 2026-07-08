import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { FileWarning, QuestionOption } from "@adc/shared";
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

export const issueSeverity = pgEnum("issue_severity", ["info", "warning", "error"]);
export const diffKind = pgEnum("diff_kind", ["cell_update", "row_delete"]);
export const diffStatus = pgEnum("diff_status", ["proposed", "accepted", "rejected"]);
export const exportStatus = pgEnum("export_status", ["idle", "running", "ready", "failed"]);
export const llmStatus = pgEnum("llm_status", ["idle", "running", "ready", "skipped", "failed"]);
export const userPlan = pgEnum("user_plan", ["free", "paid"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  plan: userPlan("plan").notNull().default("free"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// One-time login tokens (magic link). Stored as a hash; TTL enforced by expires_at.
export const magicLinks = pgTable("magic_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id"),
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
  userId: uuid("user_id"),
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
  exportStatus: exportStatus("export_status").notNull().default("idle"),
  cleanFileKey: text("clean_file_key"),
  reportKey: text("report_key"),
  exportFailureReason: text("export_failure_reason"),
  llmConsent: boolean("llm_consent").notNull().default(false),
  llmStatus: llmStatus("llm_status").notNull().default("idle"),
  llmTokensUsed: integer("llm_tokens_used").notNull().default(0),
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
  /** LLM semantic classification (Iteration 4); null until classified. */
  semanticType: text("semantic_type"),
});

// Every finding is persisted as an issue (powers the grouped summary + flags).
export const issues = pgTable("issues", {
  id: uuid("id").primaryKey().defaultRandom(),
  fileId: uuid("file_id").notNull(),
  detector: text("detector").notNull(),
  rowId: text("row_id").notNull(),
  column: text("column"),
  code: text("code").notNull(),
  severity: issueSeverity("severity").notNull(),
  confidence: real("confidence").notNull(),
});

// Findings that carry a fix become proposed diffs (accept/reject).
export const diffs = pgTable("diffs", {
  id: uuid("id").primaryKey().defaultRandom(),
  fileId: uuid("file_id").notNull(),
  rowId: text("row_id").notNull(),
  column: text("column"),
  kind: diffKind("kind").notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  detector: text("detector").notNull(),
  code: text("code").notNull(),
  confidence: real("confidence").notNull(),
  reasoning: text("reasoning").notNull(),
  status: diffStatus("status").notNull().default("proposed"),
  /** Prompt version for LLM-sourced diffs (reproducibility); null for deterministic ones. */
  promptVersion: text("prompt_version"),
});

// Durable LLM response cache (same value never re-sent across files).
export const llmCache = pgTable("llm_cache", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Open clarifications a detector needs (e.g. ambiguous date order). Regenerated each detect run.
export const columnQuestions = pgTable("column_questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  fileId: uuid("file_id").notNull(),
  detector: text("detector").notNull(),
  column: text("column").notNull(),
  code: text("code").notNull(),
  prompt: text("prompt").notNull(),
  options: jsonb("options").$type<QuestionOption[]>().notNull().default([]),
});

// User answers / settings fed back into the next detect run. Persist across runs.
export const columnAnswers = pgTable("column_answers", {
  id: uuid("id").primaryKey().defaultRandom(),
  fileId: uuid("file_id").notNull(),
  column: text("column").notNull(),
  code: text("code").notNull(),
  value: text("value").notNull(),
});
