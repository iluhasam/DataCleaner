import { parsePhoneNumberFromString } from "libphonenumber-js";
import type { Detector, Finding } from "@adc/shared";
import { isPhoneColumn, names } from "../routing";

/** Default region for bare (non-`+`) numbers. Belarus for the MVP audience. */
const DEFAULT_REGION = "BY" as const;

/**
 * Normalises phone columns to international format via libphonenumber-js.
 * Valid-but-differently-formatted → `phone_normalize` (conf 0.96); unparseable → flag.
 */
export const phoneDetector: Detector = {
  id: "phone",
  createRun(ctx) {
    const columns = names(ctx.columns, isPhoneColumn);
    const findings: Finding[] = [];

    return {
      onRow(row) {
        for (const col of columns) {
          const v = row.data[col];
          if (v === null || v === undefined || v === "") continue;

          const parsed = parsePhoneNumberFromString(v, DEFAULT_REGION);
          if (parsed && parsed.isValid()) {
            const formatted = parsed.formatInternational();
            if (formatted !== v) {
              findings.push({
                detector: "phone",
                rowId: row.rowId,
                column: col,
                code: "phone_normalize",
                severity: "info",
                confidence: 0.96,
                reasoning: "Приведение телефона к международному формату.",
                fix: { kind: "cell_update", oldValue: v, newValue: formatted },
              });
            }
          } else {
            findings.push({
              detector: "phone",
              rowId: row.rowId,
              column: col,
              code: "invalid_phone",
              severity: "error",
              confidence: 1,
              reasoning: "Не удалось распознать как корректный телефонный номер.",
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
