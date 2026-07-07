import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { inferType, parseCsv, parseXlsx } from "../src/index";
import type { ParsedRow } from "../src/types";

const fx = (name: string): string => resolve(__dirname, "fixtures", name);
const buf = (name: string): Buffer => readFileSync(fx(name));

async function collect(rows: AsyncIterable<ParsedRow>): Promise<ParsedRow[]> {
  const out: ParsedRow[] = [];
  for await (const r of rows) out.push(r);
  return out;
}

describe("CSV parsing", () => {
  it("parses plain UTF-8 comma CSV", async () => {
    const { meta, rows } = await parseCsv(buf("utf8-plain.csv"));
    expect(meta.delimiter).toBe(",");
    expect(meta.columns).toEqual(["name", "email"]);
    const data = await collect(rows);
    expect(data).toHaveLength(2);
    expect(data[0]!.data).toEqual({ name: "Анна", email: "anna@example.com" });
    expect(data[0]!.rowId).toBe("r0");
  });

  it("strips a UTF-8 BOM without corrupting the first header", async () => {
    const { meta, rows } = await parseCsv(buf("utf8-bom.csv"));
    expect(meta.columns).toEqual(["name", "city"]);
    const data = await collect(rows);
    expect(data[0]!.data).toEqual({ name: "Анна", city: "Москва" });
  });

  it("decodes windows-1251 and detects the ';' delimiter", async () => {
    const { meta, rows } = await parseCsv(buf("cp1251-semicolon.csv"));
    expect(meta.delimiter).toBe(";");
    expect((meta.encoding ?? "").toLowerCase()).toContain("1251");
    expect(meta.columns).toEqual(["имя", "город"]);
    const data = await collect(rows);
    expect(data[0]!.data).toEqual({ имя: "Иванов Иван", город: "Москва" });
    expect(data[1]!.data["город"]).toBe("Санкт-Петербург");
  });

  it("handles quotes-in-quotes and newlines inside cells", async () => {
    const { meta, rows } = await parseCsv(buf("quoted-newlines.csv"));
    expect(meta.columns).toEqual(["name", "note"]);
    const data = await collect(rows);
    expect(data[0]!.data).toEqual({ name: "Иванов, Иван", note: "строка1\nстрока2" });
    expect(data[1]!.data).toEqual({ name: 'O"Brien', note: 'says "hi"' });
  });
});

describe("XLSX parsing", () => {
  it("reads Excel serial dates as calendar dates and warns", async () => {
    const { meta, rows } = await parseXlsx(buf("serial-dates.xlsx"));
    expect(meta.columns).toEqual(["name", "signed_at"]);
    const data = await collect(rows);
    expect(data[0]!.data["signed_at"]).toBe("2024-01-10");
    expect(data[1]!.data["signed_at"]).toBe("2023-12-31");
    expect(meta.warnings.some((w) => w.code === "excel_serial_date")).toBe(true);
  });

  it("recovers phone numbers Excel stored as numbers and warns", async () => {
    const { meta, rows } = await parseXlsx(buf("scientific-phone.xlsx"));
    const data = await collect(rows);
    // Full digits recovered — not "8.9E+10".
    expect(data[0]!.data["phone"]).toBe("89161234568");
    expect(data[1]!.data["phone"]).toBe("79031234567");
    expect(meta.warnings.some((w) => w.code === "excel_scientific_number")).toBe(true);
  });
});

describe("type inference (profile, display-only)", () => {
  it("classifies common column shapes", () => {
    expect(inferType(["a@b.com", "c@d.io", null])).toBe("email");
    expect(inferType(["2024-01-10", "2023-12-31"])).toBe("date");
    expect(inferType(["1,5", "2.0", "3"])).toBe("number");
    expect(inferType(["+7 916 123-45-67", "89161234568"])).toBe("phone");
    expect(inferType(["Москва", "Казань"])).toBe("string");
    expect(inferType([null, "", "  "])).toBe("unknown");
  });
});
