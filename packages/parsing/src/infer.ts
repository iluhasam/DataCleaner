import type { InferredType } from "@adc/shared";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Deliberately loose: 7–15 digits with optional +, spaces, dashes, parens.
const PHONE_RE = /^\+?[\d\s()-]{7,20}$/;
const DIGITS_RE = /\d/;

/** Accepts both `1.5` and `1,5`; rejects phone-like/dashed strings. */
function looksNumeric(v: string): boolean {
  const s = v.trim().replace(",", ".");
  if (s === "") return false;
  return /^-?\d+(\.\d+)?$/.test(s);
}

function looksDate(v: string): boolean {
  const s = v.trim();
  // ISO, dotted, or slashed day/month/year — coarse on purpose (real date parsing is a detector's job).
  return (
    /^\d{4}-\d{1,2}-\d{1,2}([ T].*)?$/.test(s) ||
    /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(s)
  );
}

/**
 * Heuristic column type for the profile view. Display-only — never mutates data.
 * Decides by majority over the non-empty sample.
 */
export function inferType(samples: (string | null)[]): InferredType {
  const values = samples.filter((v): v is string => v !== null && v.trim() !== "");
  if (values.length === 0) return "unknown";

  const share = (pred: (v: string) => boolean): number =>
    values.filter(pred).length / values.length;

  if (share((v) => EMAIL_RE.test(v.trim())) >= 0.8) return "email";
  if (share(looksDate) >= 0.8) return "date";
  if (share(looksNumeric) >= 0.8) return "number";
  // Phones only after numbers/dates, and require actual digits.
  if (share((v) => PHONE_RE.test(v.trim()) && DIGITS_RE.test(v)) >= 0.8) return "phone";
  return "string";
}
