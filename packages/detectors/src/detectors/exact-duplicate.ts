import { createHash } from "node:crypto";
import type { Detector, Finding } from "@adc/shared";

/**
 * Flags exact duplicate rows (identical across all columns), proposing deletion
 * of later copies while keeping the first. Stores only row digests, not rows.
 */
export const exactDuplicateDetector: Detector = {
  id: "exact-duplicate",
  createRun(ctx) {
    const columns = ctx.columns.map((c) => c.name);
    const seen = new Map<string, string>(); // digest -> first rowId
    const findings: Finding[] = [];

    const digest = (data: Record<string, string | null>): string => {
      const h = createHash("sha1");
      // Separator + explicit null marker so "ab|c" != "a|bc" and "" != null.
      for (const c of columns) {
        const v = data[c];
        h.update(v === null || v === undefined ? " <null> " : `${v} `);
      }
      return h.digest("base64");
    };

    return {
      onRow(row) {
        const d = digest(row.data);
        const first = seen.get(d);
        if (first === undefined) {
          seen.set(d, row.rowId);
          return;
        }
        findings.push({
          detector: "exact-duplicate",
          rowId: row.rowId,
          column: null,
          code: "duplicate_row",
          severity: "warning",
          confidence: 1,
          reasoning: `Точный дубль строки ${first}.`,
          fix: { kind: "row_delete", oldValue: null, newValue: null },
        });
      },
      finish() {
        return findings;
      },
    };
  },
};
