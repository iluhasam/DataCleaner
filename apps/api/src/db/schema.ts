import { pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Iteration 0: only the `jobs` table exists — enough to prove migrations apply.
 * The full diff/issue/file schema lands in Iteration 2, when its shape is
 * driven by real detectors rather than guessed up front.
 */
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

export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  status: jobStatus("status").notNull().default("pending"),
  stage: pipelineStage("stage"),
  failureReason: text("failure_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
