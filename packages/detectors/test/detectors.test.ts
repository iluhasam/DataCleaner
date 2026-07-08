import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { DetectorRowInput, FileColumn } from "@adc/shared";
import { parseFile } from "@adc/parsing";
import { ALL_DETECTORS, emailDetector, emptyDetector, exactDuplicateDetector, runDetectors } from "../src/index";

function col(name: string, inferredType: FileColumn["inferredType"] = "string"): FileColumn {
  return { position: 0, name, inferredType, sampleValues: [], nonEmptyCount: 0, semanticType: null };
}

async function* rows(items: Array<{ data: Record<string, string | null> }>): AsyncGenerator<DetectorRowInput> {
  let i = 0;
  for (const it of items) {
    yield { rowId: `r${i}`, index: i, data: it.data };
    i++;
  }
}

async function runOne(detector: Parameters<typeof runDetectors>[0][number], columns: FileColumn[], data: Array<Record<string, string | null>>) {
  const { findings } = await runDetectors([detector], { columns, answers: [] }, rows(data.map((d) => ({ data: d }))));
  return findings;
}

describe("empty detector", () => {
  it("proposes deleting a fully-empty row and flags an empty column", async () => {
    const columns = [col("a"), col("b")];
    const findings = await runOne(emptyDetector, columns, [
      { a: "x", b: null },
      { a: null, b: null }, // empty row -> r1
      { a: "y", b: null },
    ]);
    const emptyRow = findings.find((f) => f.code === "empty_row");
    expect(emptyRow?.rowId).toBe("r1");
    expect(emptyRow?.fix).toEqual({ kind: "row_delete", oldValue: null, newValue: null });
    // column "b" is empty in every row
    expect(findings.some((f) => f.code === "empty_column" && f.column === "b")).toBe(true);
    expect(findings.some((f) => f.code === "empty_column" && f.column === "a")).toBe(false);
  });
});

describe("exact-duplicate detector", () => {
  it("flags the later copy and references the first", async () => {
    const columns = [col("name"), col("city")];
    const findings = await runOne(exactDuplicateDetector, columns, [
      { name: "Анна", city: "Москва" },
      { name: "Борис", city: "Казань" },
      { name: "Анна", city: "Москва" }, // dup of r0 -> r2
    ]);
    const dup = findings.filter((f) => f.code === "duplicate_row");
    expect(dup).toHaveLength(1);
    expect(dup[0]!.rowId).toBe("r2");
    expect(dup[0]!.reasoning).toContain("r0");
    expect(dup[0]!.fix?.kind).toBe("row_delete");
  });

  it("does not confuse differently-split rows", async () => {
    const columns = [col("a"), col("b")];
    const findings = await runOne(exactDuplicateDetector, columns, [
      { a: "ab", b: "c" },
      { a: "a", b: "bc" },
    ]);
    expect(findings).toHaveLength(0);
  });
});

describe("email detector", () => {
  const columns = [col("email", "email")];

  it("proposes a safe normalization (trim + lowercase)", async () => {
    const findings = await runOne(emailDetector, columns, [{ email: "  John@Example.COM " }]);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.code).toBe("email_normalized");
    expect(findings[0]!.confidence).toBeGreaterThanOrEqual(0.95);
    expect(findings[0]!.fix).toEqual({
      kind: "cell_update",
      oldValue: "  John@Example.COM ",
      newValue: "john@example.com",
    });
  });

  it("flags disposable domains without a fix", async () => {
    const findings = await runOne(emailDetector, columns, [{ email: "a@mailinator.com" }]);
    expect(findings[0]!.code).toBe("disposable_email");
    expect(findings[0]!.fix).toBeNull();
  });

  it("flags malformed emails", async () => {
    const findings = await runOne(emailDetector, columns, [{ email: "not-an-email" }]);
    expect(findings[0]!.code).toBe("invalid_email");
    expect(findings[0]!.severity).toBe("error");
  });

  it("passes valid emails silently", async () => {
    const findings = await runOne(emailDetector, columns, [{ email: "ok@example.com" }]);
    expect(findings).toHaveLength(0);
  });
});

// Requirement: every detector must run over all trap fixtures without crashing.
describe("engine over trap fixtures", () => {
  const fx = (name: string) => resolve(__dirname, "../../parsing/test/fixtures", name);
  const cases: Array<{ file: string; format: "csv" | "xlsx" }> = [
    { file: "utf8-plain.csv", format: "csv" },
    { file: "cp1251-semicolon.csv", format: "csv" },
    { file: "quoted-newlines.csv", format: "csv" },
    { file: "serial-dates.xlsx", format: "xlsx" },
    { file: "scientific-phone.xlsx", format: "xlsx" },
  ];

  for (const c of cases) {
    it(`runs all detectors on ${c.file}`, async () => {
      const { meta, rows: parsed } = await parseFile({ format: c.format, buffer: readFileSync(fx(c.file)) });
      const columns: FileColumn[] = meta.columns.map((name, position) => ({
        position,
        name,
        inferredType: "string",
        sampleValues: [],
        nonEmptyCount: 0,
        semanticType: null,
      }));
      const { findings } = await runDetectors(ALL_DETECTORS, { columns, answers: [] }, parsed);
      expect(Array.isArray(findings)).toBe(true);
    });
  }
});
