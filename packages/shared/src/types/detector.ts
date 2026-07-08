import { z } from "zod";
import { FileColumn } from "./file";

/** Severity buckets used to group and prioritise issues in the UI summary. */
export const IssueSeverity = z.enum(["info", "warning", "error"]);
export type IssueSeverity = z.infer<typeof IssueSeverity>;

/** How an accepted diff is applied when exporting. */
export const DiffKind = z.enum(["cell_update", "row_delete"]);
export type DiffKind = z.infer<typeof DiffKind>;

/** A proposed, safe fix attached to a finding (optional — many findings are flag-only). */
export const ProposedFix = z.object({
  kind: DiffKind,
  oldValue: z.string().nullable(),
  newValue: z.string().nullable(),
});
export type ProposedFix = z.infer<typeof ProposedFix>;

/**
 * A single detector output. Always becomes an `issue` row (for the summary/flags);
 * if it carries a `fix`, it also becomes a proposed `diff` (for accept/reject).
 */
export const Finding = z.object({
  detector: z.string(),
  rowId: z.string(),
  /** null for row-level findings (duplicate row, empty row). */
  column: z.string().nullable(),
  code: z.string(),
  severity: IssueSeverity,
  /** Auto-accept ("accept all") is only allowed for deterministic detectors at >= 0.95. */
  confidence: z.number().min(0).max(1),
  reasoning: z.string(),
  fix: ProposedFix.nullable().default(null),
});
export type Finding = z.infer<typeof Finding>;

/** Minimal row shape a detector inspects (parsed cells, normalised to string | null). */
export interface DetectorRowInput {
  rowId: string;
  index: number;
  data: Record<string, string | null>;
}

/** A clarification a detector needs from the user (e.g. ambiguous date order). */
export const QuestionOption = z.object({ value: z.string(), label: z.string() });
export type QuestionOption = z.infer<typeof QuestionOption>;

export const ColumnQuestion = z.object({
  detector: z.string(),
  /** Column the question is about ("" for file-level questions like a dedup key). */
  column: z.string(),
  code: z.string(),
  prompt: z.string(),
  options: z.array(QuestionOption),
});
export type ColumnQuestion = z.infer<typeof ColumnQuestion>;

/** A user's answer to a previously-asked question, fed back into the next detect run. */
export interface ColumnAnswer {
  column: string;
  code: string;
  value: string;
}

export interface DetectorContext {
  columns: FileColumn[];
  /** Answers to earlier questions (empty on the first pass). */
  answers: ColumnAnswer[];
}

/**
 * A stateful, single-pass detector run. The engine streams every row through
 * `onRow` (so detectors keep only bounded state — e.g. row hashes for dedup),
 * then collects `finish()`. A detector may also raise `getQuestions()` when it
 * needs user input before it can safely suggest. New detector = new file.
 */
export interface DetectorRun {
  onRow(row: DetectorRowInput): void;
  finish(): Finding[];
  getQuestions?(): ColumnQuestion[];
}

export interface Detector {
  readonly id: string;
  createRun(ctx: DetectorContext): DetectorRun;
}
