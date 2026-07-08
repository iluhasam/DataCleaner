import { once } from "node:events";
import { PassThrough } from "node:stream";
import { and, asc, eq } from "drizzle-orm";
import ExcelJS from "exceljs";
import { diffs, fileColumns, files } from "@adc/db";
import { putStream, putUpload, readAllRows } from "@adc/storage";
import { db, storage } from "../clients";

/** RFC4180-ish CSV escaping; also quotes leading/trailing whitespace. */
function csvField(v: string | null): string {
  const s = v ?? "";
  if (/[",\r\n]/.test(s) || /^\s|\s$/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * apply + export stages: overlay accepted diffs onto the immutable source rows and
 * write a clean CSV (streamed) plus an XLSX change report. Source is never mutated.
 */
export async function runExport(fileId: string): Promise<void> {
  await db
    .update(files)
    .set({ exportStatus: "running", exportFailureReason: null })
    .where(eq(files.id, fileId));

  try {
    const file = await db.query.files.findFirst({ where: eq(files.id, fileId) });
    if (!file || !file.parsedKey) throw new Error("file not ready for export");

    const cols = await db
      .select()
      .from(fileColumns)
      .where(eq(fileColumns.fileId, fileId))
      .orderBy(asc(fileColumns.position));
    const columnNames = cols.map((c) => c.name);

    const accepted = await db
      .select()
      .from(diffs)
      .where(and(eq(diffs.fileId, fileId), eq(diffs.status, "accepted")));

    const deleted = new Set<string>();
    const updates = new Map<string, Map<string, string | null>>();
    for (const d of accepted) {
      if (d.kind === "row_delete") {
        deleted.add(d.rowId);
      } else if (d.column) {
        const m = updates.get(d.rowId) ?? new Map<string, string | null>();
        m.set(d.column, d.newValue);
        updates.set(d.rowId, m);
      }
    }

    // ── Clean CSV (streamed to storage) ──
    const cleanKey = `export/${fileId}/clean.csv`;
    const pass = new PassThrough();
    const uploadPromise = putUpload(storage, cleanKey, pass, "text/csv; charset=utf-8");
    pass.write("﻿"); // UTF-8 BOM so Excel opens Cyrillic correctly
    pass.write(`${columnNames.map(csvField).join(",")}\r\n`);
    for await (const row of readAllRows(storage, file.parsedKey)) {
      if (deleted.has(row.rowId)) continue;
      const upd = updates.get(row.rowId);
      const line = columnNames
        .map((c) => csvField(upd && upd.has(c) ? (upd.get(c) ?? null) : (row.data[c] ?? null)))
        .join(",");
      if (!pass.write(`${line}\r\n`)) await once(pass, "drain");
    }
    pass.end();
    await uploadPromise;

    // ── Change report (XLSX) ──
    const reportKey = `export/${fileId}/report.xlsx`;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Изменения");
    ws.addRow(["Строка", "Колонка", "Было", "Стало", "Действие", "Детектор", "Уверенность", "Причина"]);
    for (const d of accepted) {
      ws.addRow([
        d.rowId,
        d.column ?? "(вся строка)",
        d.oldValue ?? "",
        d.kind === "row_delete" ? "(удалено)" : (d.newValue ?? ""),
        d.kind,
        d.detector,
        d.confidence,
        d.reasoning,
      ]);
    }
    type WriteBufferArg = Parameters<typeof putStream>[2];
    const reportBuf = Buffer.from(await wb.xlsx.writeBuffer()) as unknown as WriteBufferArg;
    await putStream(
      storage,
      reportKey,
      reportBuf,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    await db
      .update(files)
      .set({ exportStatus: "ready", cleanFileKey: cleanKey, reportKey })
      .where(eq(files.id, fileId));
    console.log(`[worker] export ready file=${fileId} deleted=${deleted.size} updated=${updates.size}`);
  } catch (err) {
    await db
      .update(files)
      .set({ exportStatus: "failed", exportFailureReason: "Не удалось сформировать экспорт." })
      .where(eq(files.id, fileId));
    throw err;
  }
}
