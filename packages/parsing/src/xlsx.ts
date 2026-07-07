import ExcelJS from "exceljs";
import type { FileWarning } from "@adc/shared";
import { isHeaderCandidate, normalizeHeader, toRecord } from "./header";
import type { CellValue, ParseOutput, ParsedRow } from "./types";

const MAX_HEADER_SCAN = 50;

function numberToPlain(n: number): string {
  if (Number.isInteger(n)) {
    return Math.abs(n) < 1e15 ? n.toString() : BigInt(n).toString();
  }
  return n.toString();
}

function dateToText(d: Date): string {
  const iso = d.toISOString();
  // Midnight UTC -> date only; otherwise keep the full timestamp.
  return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
}

interface Coerced {
  text: CellValue;
  isDate: boolean;
  isBigNumber: boolean;
  isFormula: boolean;
}

// exceljs cell values are loosely typed; we branch on shape deliberately.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function coerceCell(value: any): Coerced {
  const base: Coerced = { text: null, isDate: false, isBigNumber: false, isFormula: false };
  if (value === null || value === undefined) return base;

  if (typeof value === "number") {
    return {
      ...base,
      text: numberToPlain(value),
      isBigNumber: Number.isInteger(value) && Math.abs(value) >= 1e10,
    };
  }
  if (typeof value === "boolean") return { ...base, text: value ? "true" : "false" };
  if (typeof value === "string") return { ...base, text: value };
  if (value instanceof Date) return { ...base, text: dateToText(value), isDate: true };

  if (typeof value === "object") {
    if ("error" in value) return { ...base, text: String(value.error) };
    if ("richText" in value && Array.isArray(value.richText)) {
      return { ...base, text: value.richText.map((r: { text: string }) => r.text).join("") };
    }
    if ("formula" in value || "sharedFormula" in value) {
      const inner = coerceCell(value.result ?? null);
      return { ...inner, isFormula: true };
    }
    if ("text" in value) return { ...base, text: String(value.text) }; // hyperlink cell
  }
  return { ...base, text: String(value) };
}

/**
 * Parses the first worksheet of an XLSX buffer.
 *
 * Uses exceljs `load()` (whole-workbook) rather than its streaming reader, which
 * crashes on many real files due to workbook.xml ordering. Bounded by the 20 MB
 * upload cap. The row interface stays a stream so downstream code is unaffected
 * if we later switch to a true streaming reader.
 */
export async function parseXlsx(input: Buffer): Promise<ParseOutput> {
  const workbook = new ExcelJS.Workbook();
  // exceljs's bundled types predate @types/node 22's generic Buffer; the value is a real Buffer.
  type LoadArg = Parameters<typeof workbook.xlsx.load>[0];
  await workbook.xlsx.load(input as unknown as LoadArg);
  const worksheet = workbook.worksheets[0];
  const warnings: FileWarning[] = [];

  if (!worksheet) {
    return {
      meta: { format: "xlsx", columns: [], headerRowIndex: 0, encoding: null, delimiter: null, sheetName: null, warnings },
      rows: (async function* () {})(),
    };
  }

  const sheetName = worksheet.name;
  if (workbook.worksheets.length > 1) {
    warnings.push({
      code: "xlsx_first_sheet_only",
      message: `В книге ${workbook.worksheets.length} листов. Обработан только первый — «${sheetName}».`,
      column: null,
    });
  }

  const width = worksheet.columnCount;
  const rawRows: { cells: CellValue[]; flags: Coerced[] }[] = [];
  worksheet.eachRow({ includeEmpty: true }, (row) => {
    const cells: CellValue[] = [];
    const flags: Coerced[] = [];
    for (let c = 1; c <= width; c++) {
      const coerced = coerceCell(row.getCell(c).value);
      cells.push(coerced.text);
      flags.push(coerced);
    }
    rawRows.push({ cells, flags });
  });

  // Locate the header among the first rows.
  let headerRowIndex = 0;
  let columns: string[] | null = null;
  for (let i = 0; i < Math.min(rawRows.length, MAX_HEADER_SCAN); i++) {
    if (isHeaderCandidate(rawRows[i]!.cells)) {
      columns = normalizeHeader(rawRows[i]!.cells);
      headerRowIndex = i;
      break;
    }
  }
  if (columns === null) {
    const idx = rawRows.findIndex((r) => r.cells.some((v) => v !== null && v !== ""));
    const at = idx === -1 ? 0 : idx;
    columns = normalizeHeader(rawRows[at]?.cells ?? []);
    headerRowIndex = at;
  }
  const cols = columns;

  // Column-level trap warnings (computed over all data rows, so meta is complete up front).
  const seenWarn = new Set<string>();
  const addWarn = (code: string, column: string, message: string): void => {
    const key = `${code}:${column}`;
    if (seenWarn.has(key)) return;
    seenWarn.add(key);
    warnings.push({ code, column, message });
  };
  for (let i = headerRowIndex + 1; i < rawRows.length; i++) {
    const { flags } = rawRows[i]!;
    for (let c = 0; c < cols.length; c++) {
      const f = flags[c];
      const name = cols[c]!;
      if (!f) continue;
      if (f.isDate) addWarn("excel_serial_date", name, `Колонка «${name}»: даты Excel преобразованы из внутреннего формата.`);
      if (f.isBigNumber) addWarn("excel_scientific_number", name, `Колонка «${name}»: большие числа (возможно, телефоны) Excel мог хранить в научной нотации — проверьте значения.`);
      if (f.isFormula) addWarn("excel_formula", name, `Колонка «${name}»: формулы заменены их вычисленными значениями.`);
    }
  }

  async function* rowGen(): AsyncGenerator<ParsedRow> {
    let dataIndex = 0;
    for (let i = headerRowIndex + 1; i < rawRows.length; i++) {
      yield { rowId: `r${dataIndex}`, index: dataIndex, data: toRecord(cols, rawRows[i]!.cells) };
      dataIndex++;
    }
  }

  return {
    meta: { format: "xlsx", columns: cols, headerRowIndex, encoding: null, delimiter: null, sheetName, warnings },
    rows: rowGen(),
  };
}
