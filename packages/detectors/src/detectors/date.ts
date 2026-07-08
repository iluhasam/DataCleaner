import type { ColumnQuestion, Detector, Finding } from "@adc/shared";
import { isDateColumn, names } from "../routing";
import { analyzeOrder, classify, toIso, type Classified, type Order } from "../dates";

interface Item {
  rowId: string;
  value: string;
  cls: Classified;
}

/**
 * Normalises date columns to ISO (YYYY-MM-DD). Slash dates whose day/month order
 * can't be inferred from the data raise a per-column question instead of guessing.
 * Confidence 0.9 (not auto-acceptable) — dates carry interpretation risk.
 */
export const dateDetector: Detector = {
  id: "date",
  createRun(ctx) {
    const columns = names(ctx.columns, isDateColumn);
    const answerFor = (col: string): Order | undefined =>
      ctx.answers.find((a) => a.code === "date_order" && a.column === col)?.value as Order | undefined;

    const buf = new Map<string, Item[]>(columns.map((c) => [c, []]));
    let cached: { findings: Finding[]; questions: ColumnQuestion[] } | null = null;

    const compute = () => {
      if (cached) return cached;
      const findings: Finding[] = [];
      const questions: ColumnQuestion[] = [];

      for (const col of columns) {
        const items = buf.get(col)!;
        if (items.length === 0) continue;

        // Guard name-selected columns that aren't actually dates (avoid flag spam).
        const recognized = items.filter((i) => i.cls.type !== "other").length;
        if (recognized / items.length < 0.5) continue;

        const order = analyzeOrder(items.map((i) => i.cls));
        if (order.status === "conflicting") {
          findings.push({
            detector: "date",
            rowId: "",
            column: col,
            code: "date_conflict",
            severity: "warning",
            confidence: 1,
            reasoning: "Противоречивые форматы дат в колонке — проверьте вручную.",
            fix: null,
          });
          continue;
        }

        let useOrder: Order;
        if (order.status === "ambiguous") {
          const answered = answerFor(col);
          if (!answered) {
            questions.push({
              detector: "date",
              column: col,
              code: "date_order",
              prompt: `Колонка «${col}»: как читать даты вида ДД/ММ?`,
              options: [
                { value: "DMY", label: "День/Месяц (03/04 = 3 апреля)" },
                { value: "MDY", label: "Месяц/День (03/04 = 4 марта)" },
              ],
            });
            continue;
          }
          useOrder = answered;
        } else {
          useOrder = order.order ?? answerFor(col) ?? "DMY";
        }

        for (const it of items) {
          if (it.cls.type === "other") {
            findings.push({
              detector: "date",
              rowId: it.rowId,
              column: col,
              code: "invalid_date",
              severity: "error",
              confidence: 1,
              reasoning: "Не удалось распознать дату.",
              fix: null,
            });
            continue;
          }
          const isoStr = toIso(it.cls, useOrder);
          if (isoStr && isoStr !== it.value) {
            findings.push({
              detector: "date",
              rowId: it.rowId,
              column: col,
              code: "date_normalize",
              severity: "info",
              confidence: 0.9,
              reasoning: "Приведение даты к формату ГГГГ-ММ-ДД.",
              fix: { kind: "cell_update", oldValue: it.value, newValue: isoStr },
            });
          }
        }
      }

      cached = { findings, questions };
      return cached;
    };

    return {
      onRow(row) {
        for (const col of columns) {
          const v = row.data[col];
          if (v === null || v === undefined || v === "") continue;
          buf.get(col)!.push({ rowId: row.rowId, value: v, cls: classify(v) });
        }
      },
      finish() {
        return compute().findings;
      },
      getQuestions() {
        return compute().questions;
      },
    };
  },
};
