import type { CellValue } from "./types";

const isBlank = (v: CellValue): boolean => v === null || v === "";

/** A row is empty when every cell is blank. */
export function isEmptyRow(cells: CellValue[]): boolean {
  return cells.length === 0 || cells.every(isBlank);
}

/**
 * Header heuristic: the first non-empty row whose cells are all non-blank and unique.
 * Deliberately simple for the MVP — a manual header-row override is a candidate for later.
 */
export function isHeaderCandidate(cells: CellValue[]): boolean {
  if (isEmptyRow(cells)) return false;
  if (cells.some(isBlank)) return false;
  const seen = new Set<string>();
  for (const c of cells) {
    const key = String(c).trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

/**
 * Turns a raw header row into clean, unique column names.
 * Blank cells become `column_{n}`; duplicates get a `_{n}` suffix.
 */
export function normalizeHeader(cells: CellValue[]): string[] {
  const used = new Map<string, number>();
  return cells.map((c, i) => {
    let name = (c ?? "").toString().trim();
    if (name === "") name = `column_${i + 1}`;
    const seen = used.get(name);
    if (seen === undefined) {
      used.set(name, 1);
      return name;
    }
    used.set(name, seen + 1);
    return `${name}_${seen + 1}`;
  });
}

/** Maps a raw cell array onto column names. Blank string -> null; extra cells dropped. */
export function toRecord(columns: string[], cells: CellValue[]): Record<string, CellValue> {
  const rec: Record<string, CellValue> = {};
  for (let i = 0; i < columns.length; i++) {
    const raw = cells[i];
    rec[columns[i]!] = raw === undefined || raw === "" ? null : raw;
  }
  return rec;
}
