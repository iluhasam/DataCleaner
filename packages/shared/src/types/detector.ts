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

export interface DetectorContext {
  columns: FileColumn[];
}

/**
 * A stateful, single-pass detector run. The engine streams every row through
 * `onRow` (so detectors keep only bounded state — e.g. row hashes for dedup),
 * then collects `finish()`. New detector = new file implementing `Detector`.
 */
export interface DetectorRun {
  onRow(row: DetectorRowInput): void;
  finish(): Finding[];
}

export interface Detector {
  readonly id: string;
  createRun(ctx: DetectorContext): DetectorRun;
}
