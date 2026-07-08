import type {
  ColumnQuestion,
  Detector,
  DetectorContext,
  DetectorRowInput,
  Finding,
} from "@adc/shared";

export interface DetectResult {
  findings: Finding[];
  questions: ColumnQuestion[];
}

/**
 * Runs all detectors in a single streaming pass. Each detector keeps its own
 * bounded state; rows are never accumulated by the engine.
 */
export async function runDetectors(
  detectors: Detector[],
  ctx: DetectorContext,
  rows: AsyncIterable<DetectorRowInput>,
): Promise<DetectResult> {
  const runs = detectors.map((d) => d.createRun(ctx));
  for await (const row of rows) {
    for (const run of runs) run.onRow(row);
  }
  const findings = runs.flatMap((run) => run.finish());
  const questions = runs.flatMap((run) => run.getQuestions?.() ?? []);
  return { findings, questions };
}
