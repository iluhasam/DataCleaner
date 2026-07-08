import type { FileColumn } from "@adc/shared";

/**
 * Column routing so cell-level detectors never overlap on the same cell.
 * Precedence: email > phone > date > number > text. Each cell-mutating
 * detector owns exactly one class of columns.
 */

const EMAIL_NAME = /e-?mail|почт|mail/i;
const PHONE_NAME = /phone|тел|моб|mobile|whats/i;
const DATE_NAME = /date|дата|дат[аеуы]|рожд|birth|created|signed|срок|день/i;

export function isEmailColumn(c: FileColumn): boolean {
  return c.inferredType === "email" || EMAIL_NAME.test(c.name);
}

export function isPhoneColumn(c: FileColumn): boolean {
  if (isEmailColumn(c)) return false;
  return c.inferredType === "phone" || PHONE_NAME.test(c.name);
}

export function isDateColumn(c: FileColumn): boolean {
  if (isEmailColumn(c) || isPhoneColumn(c)) return false;
  return c.inferredType === "date" || DATE_NAME.test(c.name);
}

export function isNumberColumn(c: FileColumn): boolean {
  if (isEmailColumn(c) || isPhoneColumn(c) || isDateColumn(c)) return false;
  return c.inferredType === "number";
}

/** General free-text columns (everything not owned by a typed detector). */
export function isTextColumn(c: FileColumn): boolean {
  return !isEmailColumn(c) && !isPhoneColumn(c) && !isDateColumn(c) && !isNumberColumn(c);
}

export const names = (cols: FileColumn[], pred: (c: FileColumn) => boolean): string[] =>
  cols.filter(pred).map((c) => c.name);
