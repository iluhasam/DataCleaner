import { z } from "zod";

/** Severity buckets used to group and prioritise issues in the UI summary. */
export const IssueSeverity = z.enum(["info", "warning", "error"]);
export type IssueSeverity = z.infer<typeof IssueSeverity>;

/**
 * A single detected problem in the data. A detector emits Issues;
 * the suggest stage turns applicable Issues into Diffs.
 */
export const Issue = z.object({
  detector: z.string(),
  rowId: z.string(),
  column: z.string(),
  severity: IssueSeverity,
  /** Short machine code, e.g. "invalid_email", "empty_value". */
  code: z.string(),
  /** Confidence that this really is a problem (fuzzy dups < 1; empty value == 1). */
  confidence: z.number().min(0).max(1),
});
export type Issue = z.infer<typeof Issue>;

/** Minimal column profile passed to detectors so they can opt in/out. */
export interface ColumnProfile {
  name: string;
  /** Inferred logical type; refined by the profile stage. */
  inferredType: "string" | "number" | "date" | "email" | "phone" | "unknown";
  sampleValues: string[];
}

/**
 * Detector plugin contract. A new detector is a new file implementing this —
 * no changes to the engine. `profile` lets a detector declare which columns it cares about.
 */
export interface Detector {
  readonly id: string;
  /** Return the columns this detector will inspect, given the file's column profiles. */
  profile(columns: ColumnProfile[]): ColumnProfile[];
  /** Inspect rows (already parsed & normalised into string cells) and emit issues. */
  detect(rows: Record<string, string | null>[], columns: ColumnProfile[]): Issue[];
}
