import type { Detector, Finding } from "@adc/shared";
import { isNumberColumn, names } from "../routing";

/**
 * Canonicalises numeric-as-text values to a dot decimal separator, removing
 * space thousands separators. Only when unambiguous — mixed `,`/`.` or multiple
 * commas are flagged (`number_ambiguous`), never guessed.
 */
export const numberDetector: Detector = {
  id: "number",
  createRun(ctx) {
    const columns = names(ctx.columns, isNumberColumn);
    const findings: Finding[] = [];

    const flag = (rowId: string, col: string): Finding => ({
      detector: "number",
      rowId,
      column: col,
      code: "number_ambiguous",
      severity: "warning",
      confidence: 1,
      reasoning: "Неоднозначный разделитель (тысячи или дробная часть?) — проверьте вручную.",
      fix: null,
    });

    return {
      onRow(row) {
        for (const col of columns) {
          const v = row.data[col];
          if (v === null || v === undefined || v === "") continue;

          const noSpace = v.replace(/\s/g, "");
          const commas = (noSpace.match(/,/g) ?? []).length;
          const dots = (noSpace.match(/\./g) ?? []).length;

          let candidate: string | null = null;
          if (commas === 0 && dots <= 1) {
            candidate = noSpace; // already dot-decimal (or integer); may only differ by spaces
          } else if (commas === 1 && dots === 0) {
            // "1,5" is decimal; "1,500" (exactly 3 trailing digits) could be thousands.
            const after = noSpace.slice(noSpace.indexOf(",") + 1);
            if (after.length === 3) {
              findings.push(flag(row.rowId, col));
              continue;
            }
            candidate = noSpace.replace(",", ".");
          } else {
            findings.push(flag(row.rowId, col)); // 1,2,3 / 1.2,3 — ambiguous
            continue;
          }

          if (candidate !== v && candidate !== "" && Number.isFinite(Number(candidate))) {
            findings.push({
              detector: "number",
              rowId: row.rowId,
              column: col,
              code: "number_normalize",
              severity: "info",
              confidence: 0.97,
              reasoning: "Приведение числа к единому формату (десятичная точка).",
              fix: { kind: "cell_update", oldValue: v, newValue: candidate },
            });
          }
        }
      },
      finish() {
        return findings;
      },
    };
  },
};
