import { z } from "zod";
import { ColumnQuestion, IssueSeverity } from "./detector";
import { DiffStatus } from "./diff";

/** A persisted issue (every finding becomes one). Powers the grouped summary + flags. */
export const Issue = z.object({
  id: z.string().uuid(),
  fileId: z.string().uuid(),
  detector: z.string(),
  rowId: z.string(),
  column: z.string().nullable(),
  code: z.string(),
  severity: IssueSeverity,
  confidence: z.number().min(0).max(1),
});
export type Issue = z.infer<typeof Issue>;

/** One row of the "summary first" view: e.g. "email · invalid_email · 320 (42 fixable)". */
export const IssueGroup = z.object({
  detector: z.string(),
  code: z.string(),
  severity: IssueSeverity,
  count: z.number().int().nonnegative(),
  /** How many of these have a proposed fix (a diff). */
  fixableCount: z.number().int().nonnegative(),
  /** Whether every fixable one is safe to auto-accept (deterministic & confidence >= 0.95). */
  autoAcceptable: z.boolean(),
  /** A few example values/messages for the "show examples" affordance. */
  examples: z.array(z.string()),
});
export type IssueGroup = z.infer<typeof IssueGroup>;

export const IssueSummary = z.object({
  fileId: z.string().uuid(),
  totalIssues: z.number().int().nonnegative(),
  totalDiffs: z.number().int().nonnegative(),
  acceptedDiffs: z.number().int().nonnegative(),
  groups: z.array(IssueGroup),
});
export type IssueSummary = z.infer<typeof IssueSummary>;

/** PATCH /files/:id/diffs — accept/reject individually or in bulk by detector+code. */
export const DiffReviewRequest = z.object({
  action: z.enum(["accept", "reject"]),
  /** Target a specific diff… */
  diffId: z.string().uuid().optional(),
  /** …or all diffs of a detector+code group ("accept all same type"). */
  group: z.object({ detector: z.string(), code: z.string() }).optional(),
});
export type DiffReviewRequest = z.infer<typeof DiffReviewRequest>;

export const DiffReviewResponse = z.object({
  updated: z.number().int().nonnegative(),
  status: DiffStatus,
});
export type DiffReviewResponse = z.infer<typeof DiffReviewResponse>;

/** Export lifecycle for the clean file + change report. */
export const ExportStatus = z.enum(["idle", "running", "ready", "failed"]);
export type ExportStatus = z.infer<typeof ExportStatus>;

export const AnswerRequest = z.object({
  column: z.string(),
  code: z.string(),
  value: z.string(),
});
export type AnswerRequest = z.infer<typeof AnswerRequest>;

export const FileQuestions = z.object({
  questions: z.array(ColumnQuestion),
  answers: z.array(AnswerRequest),
});
export type FileQuestions = z.infer<typeof FileQuestions>;

export const ExportInfo = z.object({
  status: ExportStatus,
  cleanFileKey: z.string().nullable(),
  reportKey: z.string().nullable(),
  failureReason: z.string().nullable(),
});
export type ExportInfo = z.infer<typeof ExportInfo>;
