// Generates the "trap" fixtures used by golden parser tests.
// Re-run with `pnpm --filter @adc/parsing make:fixtures` after changing cases.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import iconv from "iconv-lite";
import ExcelJS from "exceljs";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../test/fixtures");
mkdirSync(outDir, { recursive: true });
const out = (name, buf) => writeFileSync(resolve(outDir, name), buf);

// 1) Plain UTF-8, comma-delimited.
out(
  "utf8-plain.csv",
  Buffer.from("name,email\nАнна,anna@example.com\nБорис,boris@example.com\n", "utf8"),
);

// 2) UTF-8 with a BOM (Excel loves adding these).
out(
  "utf8-bom.csv",
  Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from("name,city\nАнна,Москва\nБорис,Казань\n", "utf8"),
  ]),
);

// 3) Windows-1251 + semicolon delimiter (classic Russian Excel export).
out(
  "cp1251-semicolon.csv",
  iconv.encode("имя;город\nИванов Иван;Москва\nПетров Пётр;Санкт-Петербург\n", "win1251"),
);

// 4) Quotes inside quotes + a newline inside a quoted cell.
out(
  "quoted-newlines.csv",
  Buffer.from(
    'name,note\n"Иванов, Иван","строка1\nстрока2"\n"O""Brien","says ""hi"""\n',
    "utf8",
  ),
);

async function writeXlsx(name, build) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");
  build(ws);
  const buf = await wb.xlsx.writeBuffer();
  out(name, Buffer.from(buf));
}

// 5) A date column stored as a real Excel date (serial number under the hood).
await writeXlsx("serial-dates.xlsx", (ws) => {
  ws.addRow(["name", "signed_at"]);
  const r1 = ws.addRow(["Анна", new Date(Date.UTC(2024, 0, 10))]);
  r1.getCell(2).numFmt = "yyyy-mm-dd";
  const r2 = ws.addRow(["Борис", new Date(Date.UTC(2023, 11, 31))]);
  r2.getCell(2).numFmt = "yyyy-mm-dd";
});

// 6) A phone stored as a number — the case Excel mangles into 8,91E+10.
await writeXlsx("scientific-phone.xlsx", (ws) => {
  ws.addRow(["name", "phone"]);
  ws.addRow(["Анна", 89161234568]);
  ws.addRow(["Борис", 79031234567]);
});

console.log(`fixtures written to ${outDir}`);
