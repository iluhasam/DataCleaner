import { useState } from "react";
import type { IssueGroup, IssueSummary } from "@adc/shared";
import { reviewDiffs } from "../lib/api";

const LABEL: Record<string, string> = {
  empty_row: "Пустые строки",
  empty_column: "Пустые колонки",
  duplicate_row: "Дубликаты строк",
  email_normalized: "Email — регистр/пробелы",
  disposable_email: "Email — одноразовые домены",
  invalid_email: "Email — невалидные",
  whitespace_trim: "Лишние пробелы",
  case_normalize: "Разнобой регистра",
  phone_normalize: "Телефон — формат",
  invalid_phone: "Телефон — невалидные",
  number_normalize: "Число — формат",
  number_ambiguous: "Число — неоднозначный разделитель",
  date_normalize: "Дата — формат",
  invalid_date: "Дата — не распознана",
  date_conflict: "Дата — противоречивые форматы",
  fuzzy_duplicate: "Похожие строки (нечёткие дубли)",
  llm_normalize: "ИИ — нормализация текста",
};

const SEVERITY_COLOR: Record<string, string> = {
  error: "bg-red-500",
  warning: "bg-amber-500",
  info: "bg-sky-500",
};

export function ReviewPanel({
  fileId,
  summary,
  onChanged,
}: {
  fileId: string;
  summary: IssueSummary;
  onChanged: () => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const act = async (group: IssueGroup, action: "accept" | "reject") => {
    const key = `${group.detector}:${group.code}:${action}`;
    setPending(key);
    setError(null);
    try {
      await reviewDiffs(fileId, { action, group: { detector: group.detector, code: group.code } });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось применить.");
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-slate-700">Найденные проблемы</h2>
        <span className="text-xs text-slate-500">
          {summary.totalIssues} проблем · принято {summary.acceptedDiffs}/{summary.totalDiffs}{" "}
          исправлений
        </span>
      </div>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      {summary.groups.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Проблем не найдено 🎉</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {summary.groups.map((g) => (
            <li key={`${g.detector}:${g.code}`} className="flex items-center gap-3 py-2.5">
              <span className={`h-2 w-2 shrink-0 rounded-full ${SEVERITY_COLOR[g.severity] ?? "bg-slate-400"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-800">
                  {LABEL[g.code] ?? `${g.detector} · ${g.code}`}{" "}
                  <span className="text-slate-400">· {g.count}</span>
                </p>
                {g.examples.length > 0 && (
                  <p className="truncate text-xs text-slate-400">напр.: {g.examples.join(", ")}</p>
                )}
              </div>
              {g.fixableCount > 0 && (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={!g.autoAcceptable || pending !== null}
                    title={g.autoAcceptable ? "" : "Массовое принятие только для уверенности ≥ 0.95"}
                    onClick={() => void act(g, "accept")}
                    className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-40"
                  >
                    Принять все {g.fixableCount}
                  </button>
                  <button
                    type="button"
                    disabled={pending !== null}
                    onClick={() => void act(g, "reject")}
                    className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Отклонить
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
