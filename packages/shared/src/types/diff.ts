import { z } from "zod";
import { DiffKind } from "./detector";

/**
 * The diff model — the heart of the product.
 * The source file is immutable. A cleaned export = source + accepted diffs.
 * This gives us undo, audit, and user trust ("AI never changes data silently").
 */
export const DiffStatus = z.enum(["proposed", "accepted", "rejected"]);
export type DiffStatus = z.infer<typeof DiffStatus>;

export const Diff = z.object({
  id: z.string().uuid(),
  fileId: z.string().uuid(),
  /** Stable identifier of the source row (assigned at parse time). */
  rowId: z.string(),
  /** null for row-level diffs (e.g. row_delete). */
  column: z.string().nullable(),
  kind: DiffKind,
  oldValue: z.string().nullable(),
  newValue: z.string().nullable(),
  detector: z.string(),
  /** 0..1. Auto-accept ("accept all") is only allowed for deterministic detectors at >= 0.95. */
  confidence: z.number().min(0).max(1),
  reasoning: z.string(),
  status: DiffStatus,
});
export type Diff = z.infer<typeof Diff>;
