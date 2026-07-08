import { useQuery } from "@tanstack/react-query";
import { downloadUrl, getExport, startExport } from "../lib/api";

export function ExportBar({ fileId, acceptedDiffs }: { fileId: string; acceptedDiffs: number }) {
  const exp = useQuery({
    queryKey: ["export", fileId],
    queryFn: () => getExport(fileId),
    refetchInterval: (q) => (q.state.data?.status === "running" ? 800 : false),
  });

  const status = exp.data?.status ?? "idle";
  const busy = status === "running";

  const onExport = async () => {
    await startExport(fileId);
    await exp.refetch();
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <button
        type="button"
        disabled={busy}
        onClick={() => void onExport()}
        className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
      >
        {busy ? "Формируем…" : "Сформировать чистый файл"}
      </button>

      <span className="text-xs text-slate-500">Применяется принятых исправлений: {acceptedDiffs}</span>

      {status === "ready" && (
        <div className="flex gap-3">
          <a
            href={downloadUrl(fileId, "clean")}
            className="text-sm font-medium text-emerald-700 underline hover:text-emerald-600"
          >
            Скачать чистый .csv
          </a>
          <a
            href={downloadUrl(fileId, "report")}
            className="text-sm font-medium text-slate-700 underline hover:text-slate-600"
          >
            Отчёт .xlsx
          </a>
        </div>
      )}
      {status === "failed" && (
        <span className="text-sm text-red-600">{exp.data?.failureReason ?? "Ошибка экспорта"}</span>
      )}
    </div>
  );
}
