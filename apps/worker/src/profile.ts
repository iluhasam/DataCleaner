import { inferType } from "@adc/parsing";
import type { CellValue } from "@adc/parsing";
import type { InferredType } from "@adc/shared";

const SAMPLES_FOR_INFERENCE = 50;
const SAMPLES_FOR_DISPLAY = 5;

export interface ColumnProfileRow {
  position: number;
  name: string;
  inferredType: InferredType;
  sampleValues: string[];
  nonEmptyCount: number;
}

/**
 * Accumulates per-column samples and non-empty counts as rows stream past,
 * without holding the whole dataset. Feeds the profile (display-only) stage.
 */
export class ColumnSampler {
  private readonly samples = new Map<string, string[]>();
  private readonly nonEmpty = new Map<string, number>();

  constructor(private readonly columns: string[]) {
    for (const c of columns) {
      this.samples.set(c, []);
      this.nonEmpty.set(c, 0);
    }
  }

  add(data: Record<string, CellValue>): void {
    for (const col of this.columns) {
      const v = data[col];
      if (v === null || v === undefined || v === "") continue;
      this.nonEmpty.set(col, (this.nonEmpty.get(col) ?? 0) + 1);
      const arr = this.samples.get(col)!;
      if (arr.length < SAMPLES_FOR_INFERENCE) arr.push(v);
    }
  }

  toColumns(): ColumnProfileRow[] {
    return this.columns.map((name, position) => {
      const samples = this.samples.get(name) ?? [];
      return {
        position,
        name,
        inferredType: inferType(samples),
        sampleValues: samples.slice(0, SAMPLES_FOR_DISPLAY),
        nonEmptyCount: this.nonEmpty.get(name) ?? 0,
      };
    });
  }
}
