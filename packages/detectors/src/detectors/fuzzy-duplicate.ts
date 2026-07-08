import type { Detector, Finding } from "@adc/shared";
import { jaroWinkler } from "../similarity";

const THRESHOLD = 0.88;
const WINDOW = 5; // compare each item to its nearest neighbours after sorting
const MAX_COMPARISONS = 500_000;

const rowNum = (rowId: string): number => Number(rowId.replace(/^r/, "")) || 0;
const normalize = (v: string): string =>
  v
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Near-duplicate rows by a user-chosen key column (opt-in via a `fuzzy_key`
 * answer). A hypothesis, never a fact: confidence is capped below the auto-accept
 * threshold so bulk-accept is impossible; the user reviews each pair.
 */
export const fuzzyDuplicateDetector: Detector = {
  id: "fuzzy-duplicate",
  createRun(ctx) {
    const keyCol = ctx.answers.find((a) => a.code === "fuzzy_key")?.value;
    const active = !!keyCol && ctx.columns.some((c) => c.name === keyCol);
    const items: { rowId: string; norm: string; original: string }[] = [];

    return {
      onRow(row) {
        if (!active) return;
        const v = row.data[keyCol!];
        if (v === null || v === undefined || v === "") return;
        const norm = normalize(v);
        if (norm !== "") items.push({ rowId: row.rowId, norm, original: v });
      },
      finish(): Finding[] {
        if (!active || items.length < 2) return [];
        items.sort((a, b) => (a.norm < b.norm ? -1 : a.norm > b.norm ? 1 : 0));

        const findings: Finding[] = [];
        const flagged = new Set<string>();
        let comparisons = 0;

        for (let i = 0; i < items.length && comparisons < MAX_COMPARISONS; i++) {
          for (let j = i + 1; j < Math.min(i + 1 + WINDOW, items.length); j++) {
            comparisons++;
            const a = items[i]!;
            const b = items[j]!;
            if (a.norm === b.norm) continue; // exact handled by exact-duplicate
            const sim = jaroWinkler(a.norm, b.norm);
            if (sim < THRESHOLD) continue;

            // Keep the earlier row; flag the later one.
            const [keep, drop] = rowNum(a.rowId) <= rowNum(b.rowId) ? [a, b] : [b, a];
            if (flagged.has(drop.rowId)) continue;
            flagged.add(drop.rowId);

            findings.push({
              detector: "fuzzy-duplicate",
              rowId: drop.rowId,
              column: null,
              code: "fuzzy_duplicate",
              severity: "warning",
              // Capped below 0.95 so it can never be bulk-auto-accepted.
              confidence: Math.min(sim, 0.94),
              reasoning: `Похоже на строку ${keep.rowId} (${Math.round(sim * 100)}%): «${drop.original}» ~ «${keep.original}»`,
              fix: { kind: "row_delete", oldValue: null, newValue: null },
            });
          }
        }
        return findings;
      },
    };
  },
};
