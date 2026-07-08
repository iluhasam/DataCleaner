import { describe, expect, it } from "vitest";
import type { DetectorRowInput, FileColumn } from "@adc/shared";
import { numberDetector, phoneDetector, runDetectors, whitespaceDetector } from "../src/index";

function col(name: string, inferredType: FileColumn["inferredType"] = "string"): FileColumn {
  return { position: 0, name, inferredType, sampleValues: [], nonEmptyCount: 0, semanticType: null };
}
async function* rows(data: Array<Record<string, string | null>>): AsyncGenerator<DetectorRowInput> {
  let i = 0;
  for (const d of data) yield { rowId: `r${i}`, index: i++, data: d };
}
const run = async (det: Parameters<typeof runDetectors>[0][number], columns: FileColumn[], data: Array<Record<string, string | null>>) =>
  (await runDetectors([det], { columns, answers: [] }, rows(data))).findings;

describe("whitespace / case detector", () => {
  const columns = [col("name")];
  it("trims and collapses whitespace (safe)", async () => {
    const f = await run(whitespaceDetector, columns, [{ name: "  Иванов   Иван " }]);
    expect(f[0]!.code).toBe("whitespace_trim");
    expect(f[0]!.fix?.newValue).toBe("Иванов Иван");
    expect(f[0]!.confidence).toBeGreaterThanOrEqual(0.95);
  });
  it("proposes Title Case for all-caps (manual accept only)", async () => {
    const f = await run(whitespaceDetector, columns, [{ name: "ИВАНОВ ИВАН" }]);
    expect(f[0]!.code).toBe("case_normalize");
    expect(f[0]!.fix?.newValue).toBe("Иванов Иван");
    expect(f[0]!.confidence).toBeLessThan(0.95); // not auto-acceptable
  });
  it("leaves already-clean values", async () => {
    const f = await run(whitespaceDetector, columns, [{ name: "Иванов Иван" }]);
    expect(f).toHaveLength(0);
  });
});

describe("phone detector (region BY)", () => {
  const columns = [col("phone")];
  it("normalizes a valid number to international format", async () => {
    const f = await run(phoneDetector, columns, [{ phone: "+375291234567" }]);
    expect(f[0]!.code).toBe("phone_normalize");
    expect(f[0]!.fix?.newValue?.startsWith("+375")).toBe(true);
  });
  it("flags an unparseable number", async () => {
    const f = await run(phoneDetector, columns, [{ phone: "12" }]);
    expect(f[0]!.code).toBe("invalid_phone");
  });
});

describe("number-as-text detector", () => {
  const columns = [col("amount", "number")];
  it("normalizes comma decimals to a dot", async () => {
    const f = await run(numberDetector, columns, [{ amount: "1,5" }]);
    expect(f[0]!.code).toBe("number_normalize");
    expect(f[0]!.fix?.newValue).toBe("1.5");
  });
  it("removes space thousands separators", async () => {
    const f = await run(numberDetector, columns, [{ amount: "1 234" }]);
    expect(f[0]!.fix?.newValue).toBe("1234");
  });
  it("flags ambiguous comma-with-3-digits (thousands vs decimal)", async () => {
    const f = await run(numberDetector, columns, [{ amount: "1,500" }]);
    expect(f[0]!.code).toBe("number_ambiguous");
    expect(f[0]!.fix).toBeNull();
  });
});
