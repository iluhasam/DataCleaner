import { useCallback, useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { FileColumn, RowRecord } from "@adc/shared";
import { getRows } from "../lib/api";

const PAGE = 100;
const ROW_H = 36;
const COL_W = 200;

/**
 * Virtualized, read-only table. Only visible rows are rendered; pages are fetched
 * on demand from the backend as the user scrolls (never loads the whole dataset).
 */
export function DataTable({
  fileId,
  columns,
  total,
}: {
  fileId: string;
  columns: FileColumn[];
  total: number;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [rowsByIndex, setRowsByIndex] = useState<Map<number, RowRecord>>(new Map());
  const loading = useRef<Set<number>>(new Set());

  const virtualizer = useVirtualizer({
    count: total,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_H,
    overscan: 12,
  });
  const items = virtualizer.getVirtualItems();

  const ensure = useCallback(
    (start: number, end: number) => {
      const firstPage = Math.floor(start / PAGE);
      const lastPage = Math.floor(end / PAGE);
      for (let p = firstPage; p <= lastPage; p++) {
        if (loading.current.has(p) || rowsByIndex.has(p * PAGE)) continue;
        loading.current.add(p);
        getRows(fileId, p * PAGE, PAGE)
          .then((page) => {
            setRowsByIndex((prev) => {
              const m = new Map(prev);
              for (const r of page.rows) m.set(r.index, r);
              return m;
            });
          })
          .catch(() => {})
          .finally(() => loading.current.delete(p));
      }
    },
    [fileId, rowsByIndex],
  );

  useEffect(() => {
    const first = items[0];
    const last = items[items.length - 1];
    if (first && last) ensure(first.index, last.index);
  }, [items, ensure]);

  const width = columns.length * COL_W;

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div ref={parentRef} className="h-[600px] overflow-auto">
        <div
          style={{ width }}
          className="sticky top-0 z-10 flex bg-slate-50 text-xs font-medium text-slate-600"
        >
          {columns.map((c) => (
            <div
              key={c.position}
              style={{ width: COL_W }}
              className="truncate border-b border-r border-slate-200 px-3 py-2"
            >
              {c.name}
            </div>
          ))}
        </div>

        <div style={{ height: virtualizer.getTotalSize(), width, position: "relative" }}>
          {items.map((vi) => {
            const row = rowsByIndex.get(vi.index);
            return (
              <div
                key={vi.key}
                style={{
                  position: "absolute",
                  top: 0,
                  transform: `translateY(${vi.start}px)`,
                  height: ROW_H,
                  width,
                }}
                className="flex"
              >
                {columns.map((c) => (
                  <div
                    key={c.position}
                    style={{ width: COL_W }}
                    className="truncate border-b border-r border-slate-100 px-3 py-2 text-sm text-slate-700"
                  >
                    {row ? (row.data[c.name] ?? "") : "…"}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
