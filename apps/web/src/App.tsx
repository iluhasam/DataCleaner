import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDiffs, getIssues, getJob, getProfile } from "./lib/api";
import { Uploader } from "./components/Uploader";
import { ProfilePanel } from "./components/ProfilePanel";
import { ReviewPanel } from "./components/ReviewPanel";
import { ExportBar } from "./components/ExportBar";
import { DataTable } from "./components/DataTable";

interface Ids {
  jobId: string;
  fileId: string;
}

export function App() {
  const [ids, setIds] = useState<Ids | null>(null);
  const qc = useQueryClient();

  const job = useQuery({
    queryKey: ["job", ids?.jobId],
    queryFn: () => getJob(ids!.jobId),
    enabled: !!ids,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "completed" || s === "failed" ? false : 800;
    },
  });

  const failed = job.data?.status === "failed";
  const done = job.data?.status === "completed";

  const profile = useQuery({
    queryKey: ["profile", ids?.fileId],
    queryFn: () => getProfile(ids!.fileId),
    enabled: !!ids && done,
  });
  const issues = useQuery({
    queryKey: ["issues", ids?.fileId],
    queryFn: () => getIssues(ids!.fileId),
    enabled: !!ids && done,
  });
  const diffs = useQuery({
    queryKey: ["diffs", ids?.fileId],
    queryFn: () => getDiffs(ids!.fileId),
    enabled: !!ids && done,
  });

  const refreshReview = () => {
    if (!ids) return;
    void qc.invalidateQueries({ queryKey: ["issues", ids.fileId] });
    void qc.invalidateQueries({ queryKey: ["diffs", ids.fileId] });
    void qc.invalidateQueries({ queryKey: ["export", ids.fileId] });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">AI Data Cleaner</h1>
            <p className="text-sm text-slate-500">Итерация 2 — детекторы, правки, экспорт</p>
          </div>
          {ids && (
            <button
              type="button"
              onClick={() => setIds(null)}
              className="text-sm text-slate-500 hover:text-slate-800"
            >
              Загрузить другой файл
            </button>
          )}
        </header>

        {!ids && <Uploader onUploaded={setIds} />}

        {ids && !done && (
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            {failed ? (
              <p className="text-sm text-red-600">
                Ошибка: {job.data?.failureReason ?? "не удалось обработать файл"}
              </p>
            ) : (
              <p className="text-sm text-slate-600">
                Обработка…{job.data?.stage ? ` (${job.data.stage})` : ""}
                {typeof job.data?.processedRows === "number"
                  ? ` · ${job.data.processedRows} строк`
                  : ""}
              </p>
            )}
          </div>
        )}

        {ids && done && profile.data && (
          <div className="space-y-6">
            <ProfilePanel profile={profile.data} />
            {issues.data && (
              <ReviewPanel fileId={ids.fileId} summary={issues.data} onChanged={refreshReview} />
            )}
            <ExportBar fileId={ids.fileId} acceptedDiffs={issues.data?.acceptedDiffs ?? 0} />
            <DataTable
              fileId={ids.fileId}
              columns={profile.data.columns}
              total={profile.data.file.rowCount ?? 0}
              diffs={diffs.data ?? []}
            />
          </div>
        )}
      </div>
    </div>
  );
}
