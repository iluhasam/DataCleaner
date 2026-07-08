import { describe, expect, it } from "vitest";
import type { ColumnAnswer, DetectorRowInput, FileColumn } from "@adc/shared";
import { dateDetector, fuzzyDuplicateDetector, runDetectors } from "../src/index";

function col(name: string, inferredType: FileColumn["inferredType"] = "string"): FileColumn {
  return { position: 0, name, inferredType, sampleValues: [], nonEmptyCount: 0, semanticType: null };
}
async function* rows(data: Array<Record<string, string | null>>): AsyncGenerator<DetectorRowInput> {
  let i = 0;
  for (const d of data) yield { rowId: `r${i}`, index: i++, data: d };
}
const run = (
  det: Parameters<typeof runDetectors>[0][number],
  columns: FileColumn[],
  data: Array<Record<string, string | null>>,
  answers: ColumnAnswer[] = [],
) => runDetectors([det], { columns, answers }, rows(data));

describe("date detector", () => {
  const columns = [col("d", "date")];

  it("normalizes unambiguous dot dates to ISO", async () => {
    const { findings } = await run(dateDetector, columns, [{ d: "10.01.2024" }]);
    expect(findings[0]!.code).toBe("date_normalize");
    expect(findings[0]!.fix?.newValue).toBe("2024-01-10");
  });

  it("asks a question for ambiguous slash dates instead of guessing", async () => {
    const { findings, questions } = await run(dateDetector, columns, [
      { d: "03/04/2024" },
      { d: "05/06/2024" },
    ]);
    expect(questions).toHaveLength(1);
    expect(questions[0]!.code).toBe("date_order");
    expect(findings.filter((f) => f.code === "date_normalize")).toHaveLength(0);
  });

  it("uses the answer to resolve order", async () => {
    const { findings } = await run(dateDetector, columns, [{ d: "03/04/2024" }], [
      { column: "d", code: "date_order", value: "DMY" },
    ]);
    expect(findings[0]!.fix?.newValue).toBe("2024-04-03");
  });

  it("infers DMY from a disambiguating value (day > 12)", async () => {
    const { findings, questions } = await run(dateDetector, columns, [
      { d: "13/04/2024" },
      { d: "05/06/2024" },
    ]);
    expect(questions).toHaveLength(0);
    const byRow = Object.fromEntries(findings.map((f) => [f.rowId, f.fix?.newValue]));
    expect(byRow["r0"]).toBe("2024-04-13");
    expect(byRow["r1"]).toBe("2024-06-05");
  });
});

describe("fuzzy-duplicate detector", () => {
  const columns = [col("name")];
  const data = [{ name: "Иванов Иван" }, { name: "Иванов Иваан" }, { name: "Петров Пётр" }];

  it("does nothing without a chosen key column", async () => {
    const { findings } = await run(fuzzyDuplicateDetector, columns, data);
    expect(findings).toHaveLength(0);
  });

  it("flags near-duplicates by the key column (never auto-acceptable)", async () => {
    const { findings } = await run(fuzzyDuplicateDetector, columns, data, [
      { column: "", code: "fuzzy_key", value: "name" },
    ]);
    const fz = findings.filter((f) => f.code === "fuzzy_duplicate");
    expect(fz).toHaveLength(1);
    expect(fz[0]!.confidence).toBeLessThan(0.95);
    expect(fz[0]!.fix?.kind).toBe("row_delete");
  });
});
