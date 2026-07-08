import type { Detector, Finding } from "@adc/shared";

const isBlank = (v: string | null | undefined): boolean => v === null || v === undefined || v === "";

/**
 * Flags empty structure: fully-empty rows (proposes deletion) and fully-empty
 * columns (flag only — column removal isn't a diff kind in this iteration).
 * Per-cell emptiness is derivable from the profile, so we don't emit it here.
 */
export const emptyDetector: Detector = {
  id: "empty",
  createRun(ctx) {
    const columns = ctx.columns.map((c) => c.name);
    const nonEmpty = new Map<string, number>(columns.map((c) => [c, 0]));
    const findings: Finding[] = [];

    return {
      onRow(row) {
        let allEmpty = true;
        for (const c of columns) {
          if (!isBlank(row.data[c])) {
            allEmpty = false;
            nonEmpty.set(c, (nonEmpty.get(c) ?? 0) + 1);
          }
        }
        if (allEmpty) {
          findings.push({
            detector: "empty",
            rowId: row.rowId,
            column: null,
            code: "empty_row",
            severity: "warning",
            confidence: 1,
            reasoning: "Полностью пустая строка.",
            fix: { kind: "row_delete", oldValue: null, newValue: null },
          });
        }
      },
      finish() {
        for (const c of columns) {
          if ((nonEmpty.get(c) ?? 0) === 0) {
            findings.push({
              detector: "empty",
              rowId: "",
              column: c,
              code: "empty_column",
              severity: "info",
              confidence: 1,
              reasoning: `Колонка «${c}» пустая во всех строках.`,
              fix: null,
            });
          }
        }
        return findings;
      },
    };
  },
};
