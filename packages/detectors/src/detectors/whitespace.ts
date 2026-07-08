import type { Detector, Finding } from "@adc/shared";
import { isTextColumn, names } from "../routing";

const clean = (v: string): string => v.trim().replace(/\s+/g, " ");

const ALPHA_ONLY = /^[\p{L}\s.'-]+$/u;
const hasLetters = (v: string): boolean => v.toLowerCase() !== v.toUpperCase();

function titleCase(v: string): string {
  return v.replace(/\p{L}+/gu, (w) => w.charAt(0).toLocaleUpperCase() + w.slice(1).toLocaleLowerCase());
}

/**
 * Free-text hygiene on text columns:
 *  - `whitespace_trim` (safe, conf 0.99): trim + collapse internal whitespace;
 *  - `case_normalize` (conf 0.6, manual-accept only): Title-case values that are
 *    entirely UPPER or lower case. Only one fix per cell (whitespace takes priority).
 */
export const whitespaceDetector: Detector = {
  id: "whitespace",
  createRun(ctx) {
    const columns = names(ctx.columns, isTextColumn);
    const findings: Finding[] = [];

    return {
      onRow(row) {
        for (const col of columns) {
          const v = row.data[col];
          if (v === null || v === undefined || v === "") continue;

          const trimmed = clean(v);
          if (trimmed !== v) {
            findings.push({
              detector: "whitespace",
              rowId: row.rowId,
              column: col,
              code: "whitespace_trim",
              severity: "info",
              confidence: 0.99,
              reasoning: "Удаление лишних пробелов по краям и внутри.",
              fix: { kind: "cell_update", oldValue: v, newValue: trimmed },
            });
            continue;
          }

          // Only consider case when whitespace is already clean.
          const isUpper = v === v.toLocaleUpperCase() && hasLetters(v);
          const isLower = v === v.toLocaleLowerCase() && hasLetters(v);
          if ((isUpper || isLower) && ALPHA_ONLY.test(v)) {
            const tc = titleCase(v);
            if (tc !== v) {
              findings.push({
                detector: "whitespace",
                rowId: row.rowId,
                column: col,
                code: "case_normalize",
                severity: "info",
                confidence: 0.6,
                reasoning: "Приведение к виду «Слово С Заглавной» (проверьте вручную).",
                fix: { kind: "cell_update", oldValue: v, newValue: tc },
              });
            }
          }
        }
      },
      finish() {
        return findings;
      },
    };
  },
};
