import type { Detector, DetectorContext, DetectorRowInput, Finding } from "@adc/shared";

/**
 * Runs all detectors in a single streaming pass. Each detector keeps its own
 * bounded state; rows are never accumulated by the engine.
 */
export async function runDetectors(
  detectors: Detector[],
  ctx: DetectorContext,
  rows: AsyncIterable<DetectorRowInput>,
): Promise<Finding[]> {
  const runs = detectors.map((d) => d.createRun(ctx));
  for await (const row of rows) {
    for (const run of runs) run.onRow(row);
  }
  return runs.flatMap((run) => run.finish());
}
