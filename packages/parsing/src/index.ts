import { parseCsv } from "./csv";
import { parseXlsx } from "./xlsx";
import type { ParseOutput } from "./types";

export type { CellValue, ParsedRow, ParseMeta, ParseOutput } from "./types";
export { parseCsv, detectDelimiter } from "./csv";
export { parseXlsx } from "./xlsx";
export { inferType } from "./infer";
export { decodeBuffer } from "./encoding";

/**
 * Format-agnostic entry point. Both formats take the file as a Buffer (bounded by
 * the 20 MB upload cap); rows are still yielded one at a time by the returned iterator.
 */
export async function parseFile(
  input: { format: "csv" | "xlsx"; buffer: Buffer },
): Promise<ParseOutput> {
  return input.format === "csv" ? parseCsv(input.buffer) : parseXlsx(input.buffer);
}
