import type { Detector, Finding } from "@adc/shared";
import { isDisposableDomain } from "./disposable-domains";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_COLUMN_RE = /e-?mail|почт|mail/i;

/**
 * Validates email columns. Emits:
 *  - `email_normalized` (safe cell_update, conf 0.97) when trim+lowercase makes it valid;
 *  - `disposable_email` (flag) for valid-but-throwaway domains;
 *  - `invalid_email` (flag) for anything still malformed.
 * Never guesses typo corrections.
 */
export const emailDetector: Detector = {
  id: "email",
  createRun(ctx) {
    const columns = ctx.columns
      .filter((c) => c.inferredType === "email" || EMAIL_COLUMN_RE.test(c.name))
      .map((c) => c.name);
    const findings: Finding[] = [];

    return {
      onRow(row) {
        for (const col of columns) {
          const value = row.data[col];
          if (value === null || value === undefined || value === "") continue; // empties: empty detector

          const validAsIs = EMAIL_RE.test(value) && !isDisposableDomain(value);
          if (validAsIs) continue;

          const norm = value.trim().toLowerCase();
          const normValid = EMAIL_RE.test(norm);

          if (normValid && !isDisposableDomain(norm) && norm !== value) {
            findings.push({
              detector: "email",
              rowId: row.rowId,
              column: col,
              code: "email_normalized",
              severity: "info",
              confidence: 0.97,
              reasoning: "Приведение к нижнему регистру и удаление пробелов.",
              fix: { kind: "cell_update", oldValue: value, newValue: norm },
            });
          } else if (normValid && isDisposableDomain(norm)) {
            findings.push({
              detector: "email",
              rowId: row.rowId,
              column: col,
              code: "disposable_email",
              severity: "warning",
              confidence: 1,
              reasoning: "Одноразовый (временный) почтовый домен.",
              fix: null,
            });
          } else {
            findings.push({
              detector: "email",
              rowId: row.rowId,
              column: col,
              code: "invalid_email",
              severity: "error",
              confidence: 1,
              reasoning: "Значение не похоже на корректный email.",
              fix: null,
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
