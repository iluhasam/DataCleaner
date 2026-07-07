import { z } from "zod";

/**
 * The processing pipeline. Every job walks these stages in order.
 * Each stage becomes its own queue step with its own status in the DB
 * (wired incrementally across iterations — here we only fix the contract).
 */
export const PipelineStage = z.enum([
  "upload",
  "parse",
  "profile",
  "detect",
  "suggest",
  "review",
  "apply",
  "export",
]);
export type PipelineStage = z.infer<typeof PipelineStage>;

/** Coarse lifecycle status of a job (and, later, of an individual stage). */
export const JobStatus = z.enum(["pending", "running", "completed", "failed"]);
export type JobStatus = z.infer<typeof JobStatus>;

export const Job = z.object({
  id: z.string().uuid(),
  status: JobStatus,
  stage: PipelineStage.nullable(),
  /** Human-readable reason when status === "failed". Never contains cell values. */
  failureReason: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Job = z.infer<typeof Job>;
