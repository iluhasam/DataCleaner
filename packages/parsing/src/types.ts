import type { FileWarning, InferredType } from "@adc/shared";

export type CellValue = string | null;

export interface ParsedRow {
  /** Deterministic, stable id assigned at parse time: `r{dataIndex}`. Not the file's line number. */
  rowId: string;
  /** 0-based index among data rows (header excluded). */
  index: number;
  data: Record<string, CellValue>;
}

export interface ParseMeta {
  format: "csv" | "xlsx";
  columns: string[];
  /** 0-based raw index of the detected header row. */
  headerRowIndex: number;
  encoding: string | null;
  delimiter: string | null;
  sheetName: string | null;
  warnings: FileWarning[];
}

export interface ParseOutput {
  meta: ParseMeta;
  /** Streamed one row at a time — the consumer must not accumulate all rows in memory. */
  rows: AsyncIterable<ParsedRow>;
}

export type { InferredType };
