/** Deterministic parsing of the enumerated date formats (no heavy date libs). */

const MONTHS: Record<string, number> = {};
["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].forEach(
  (m, i) => (MONTHS[m] = i + 1),
);
["янв", "фев", "мар", "апр", "мая", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"].forEach(
  (m, i) => (MONTHS[m] = i < 5 ? i + 1 : i), // "мая"/"май" both = 5
);

export type Classified =
  | { type: "iso"; y: number; m: number; d: number }
  | { type: "dmy"; d: number; m: number; y: number } // dot format — order fixed
  | { type: "slash"; p1: number; p2: number; y: number } // order ambiguous
  | { type: "text"; d: number; m: number; y: number }
  | { type: "other" };

const yr = (s: string): number => (s.length <= 2 ? 2000 + Number(s) : Number(s));

export function classify(value: string): Classified {
  const v = value.trim();
  let m: RegExpMatchArray | null;

  if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)))
    return { type: "iso", y: +m[1]!, m: +m[2]!, d: +m[3]! };
  if ((m = v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/)))
    return { type: "dmy", d: +m[1]!, m: +m[2]!, y: yr(m[3]!) };
  if ((m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)))
    return { type: "slash", p1: +m[1]!, p2: +m[2]!, y: yr(m[3]!) };

  const mon = (name: string): number | undefined => MONTHS[name.slice(0, 3).toLowerCase()];
  if ((m = v.match(/^([A-Za-zА-Яа-я]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})$/))) {
    const mm = mon(m[1]!);
    if (mm) return { type: "text", d: +m[2]!, m: mm, y: +m[3]! };
  }
  if ((m = v.match(/^(\d{1,2})\s+([A-Za-zА-Яа-я]{3,})\.?,?\s+(\d{4})$/))) {
    const mm = mon(m[2]!);
    if (mm) return { type: "text", d: +m[1]!, m: mm, y: +m[3]! };
  }
  return { type: "other" };
}

export type Order = "DMY" | "MDY";
export type ColumnFormat =
  | { status: "resolved"; order: Order | null } // order only relevant to slash values
  | { status: "ambiguous" } // need a question
  | { status: "conflicting" }; // contradictory rows — flag, don't normalize

/** Decides how to read slash dates in a column from the values themselves. */
export function analyzeOrder(classifieds: Classified[]): ColumnFormat {
  let forcesDMY = false;
  let forcesMDY = false;
  let hasSlash = false;
  for (const c of classifieds) {
    if (c.type !== "slash") continue;
    hasSlash = true;
    if (c.p1 > 12 && c.p2 <= 12) forcesDMY = true;
    else if (c.p2 > 12 && c.p1 <= 12) forcesMDY = true;
    else if (c.p1 > 12 && c.p2 > 12) return { status: "conflicting" };
  }
  if (!hasSlash) return { status: "resolved", order: null };
  if (forcesDMY && forcesMDY) return { status: "conflicting" };
  if (forcesDMY) return { status: "resolved", order: "DMY" };
  if (forcesMDY) return { status: "resolved", order: "MDY" };
  return { status: "ambiguous" };
}

const iso = (y: number, m: number, d: number): string | null => {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

/** Normalises one classified value to ISO given the resolved slash order. */
export function toIso(c: Classified, order: Order): string | null {
  switch (c.type) {
    case "iso":
      return iso(c.y, c.m, c.d);
    case "dmy":
    case "text":
      return iso(c.y, c.m, c.d);
    case "slash":
      return order === "DMY" ? iso(c.y, c.p2, c.p1) : iso(c.y, c.p1, c.p2);
    default:
      return null;
  }
}
