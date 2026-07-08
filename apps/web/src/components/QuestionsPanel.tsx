import { useState } from "react";
import type { ColumnQuestion, FileColumn } from "@adc/shared";
import { answer } from "../lib/api";

export function QuestionsPanel({
  fileId,
  questions,
  columns,
  fuzzyKey,
  onChanged,
}: {
  fileId: string;
  questions: ColumnQuestion[];
  columns: FileColumn[];
  fuzzyKey: string | undefined;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const send = async (column: string, code: string, value: string) => {
    setBusy(true);
    try {
      await answer(fileId, { column, code, value });
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  const hasQuestions = questions.length > 0;

  return (
    <div className="space-y-3">
      {hasQuestions && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5">
          <h2 className="text-sm font-semibold text-indigo-900">Нужны уточнения</h2>
          <ul className="mt-3 space-y-3">
            {questions.map((q) => (
              <li key={`${q.column}:${q.code}`}>
                <p className="text-sm text-indigo-900">{q.prompt}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {q.options.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      disabled={busy}
                      onClick={() => void send(q.column, q.code, o.value)}
                      className="rounded-md border border-indigo-300 bg-white px-3 py-1 text-xs text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
        <span className="text-sm text-slate-600">Искать похожие строки по колонке:</span>
        <select
          disabled={busy}
          value={fuzzyKey ?? ""}
          onChange={(e) => void send("", "fuzzy_key", e.target.value)}
          className="rounded-md border border-slate-300 px-2 py-1 text-sm"
        >
          <option value="">— не искать —</option>
          {columns.map((c) => (
            <option key={c.position} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <span className="text-xs text-slate-400">нечёткие дубли — гипотеза, подтверждаете вручную</span>
      </div>
    </div>
  );
}
