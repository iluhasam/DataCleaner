import { parse } from "csv-parse";
import type { FileWarning } from "@adc/shared";
import { decodeBuffer } from "./encoding";
import { isEmptyRow, isHeaderCandidate, normalizeHeader, toRecord } from "./header";
import type { ParseOutput, ParsedRow } from "./types";

const DELIMITER_CANDIDATES = [",", ";", "\t", "|"] as const;
const MAX_HEADER_SCAN = 50;

/** Picks the delimiter that appears most consistently on the first non-empty line. */
export function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim() !== "") ?? "";
  let best = ",";
  let bestCount = -1;
  for (const d of DELIMITER_CANDIDATES) {
    // Count occurrences outside of double quotes.
    let count = 0;
    let inQuotes = false;
    for (const ch of firstLine) {
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === d && !inQuotes) count++;
    }
    if (count > bestCount) {
      bestCount = count;
      best = d;
    }
  }
  return best;
}

/**
 * Parses a CSV buffer. Encoding + delimiter are auto-detected. Rows are streamed
 * (one at a time) so a 100k-row file never materialises fully in memory.
 */
export async function parseCsv(input: Buffer): Promise<ParseOutput> {
  const { text, encoding } = decodeBuffer(input);
  const delimiter = detectDelimiter(text);
  const warnings: FileWarning[] = [];

  const parser = parse(text, {
    delimiter,
    relax_column_count: true,
    relax_quotes: true,
    skip_empty_lines: false,
    bom: false, // BOM already stripped during decode
    trim: false, // preserve whitespace for later detectors
  });
  const iterator = parser[Symbol.asyncIterator]();

  // Phase 1: read the first rows to locate the header.
  const buffered: { cells: string[]; rawIndex: number }[] = [];
  let headerRowIndex = 0;
  let columns: string[] | null = null;
  let rawIndex = -1;

  while (buffered.length < MAX_HEADER_SCAN) {
    const next = await iterator.next();
    if (next.done) break;
    rawIndex++;
    const cells = next.value as string[];
    buffered.push({ cells, rawIndex });
    if (isHeaderCandidate(cells)) {
      columns = normalizeHeader(cells);
      headerRowIndex = rawIndex;
      break;
    }
  }

  if (columns === null) {
    const firstNonEmpty = buffered.find((b) => !isEmptyRow(b.cells)) ?? buffered[0];
    columns = normalizeHeader(firstNonEmpty?.cells ?? []);
    headerRowIndex = firstNonEmpty?.rawIndex ?? 0;
  }
  const cols = columns;

  // Phase 2: stream data rows (buffered leftovers first, then the rest).
  async function* rowGen(): AsyncGenerator<ParsedRow> {
    let dataIndex = 0;
    for (const b of buffered) {
      if (b.rawIndex <= headerRowIndex) continue;
      yield { rowId: `r${dataIndex}`, index: dataIndex, data: toRecord(cols, b.cells) };
      dataIndex++;
    }
    while (true) {
      const next = await iterator.next();
      if (next.done) break;
      const cells = next.value as string[];
      yield { rowId: `r${dataIndex}`, index: dataIndex, data: toRecord(cols, cells) };
      dataIndex++;
    }
  }

  return {
    meta: {
      format: "csv",
      columns: cols,
      headerRowIndex,
      encoding,
      delimiter,
      sheetName: null,
      warnings,
    },
    rows: rowGen(),
  };
}
