import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDiffs, getIssues, getJob, getMe, getProfile, getQuestions, logout, verifyToken } from "./lib/api";
import { Login } from "./components/Login";
import { Uploader } from "./components/Uploader";
import { ProfilePanel } from "./components/ProfilePanel";
import { ConsentBar } from "./components/ConsentBar";
import { QuestionsPanel } from "./components/QuestionsPanel";
import { ReviewPanel } from "./components/ReviewPanel";
import { ExportBar } from "./components/ExportBar";
import { DataTable } from "./components/DataTable";

interface Ids {
  jobId: string;
  fileId: string;
}

export function App() {
  const qc = useQueryClient();
  const [ids, setIds] = useState<Ids | null>(null);

  // Magic-link callback: /auth?token=… → verify → clean URL → refresh session.
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) return;
    verifyToken(token)
      .catch(() => undefined)
      .finally(() => {
        window.history.replaceState({}, "", "/");
        void qc.invalidateQueries({ queryKey: ["me"] });
      });
  }, [qc]);

  const me = useQuery({ queryKey: ["me"], queryFn: getMe, retry: false });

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
    refetchInterval: (q) => (q.state.data?.file.llmStatus === "running" ? 1200 : false),
  });
  const llmStatus = profile.data?.file.llmStatus;
  useEffect(() => {
    if (llmStatus === "ready" && ids) {
      void qc.invalidateQueries({ queryKey: ["issues", ids.fileId] });
      void qc.invalidateQueries({ queryKey: ["diffs", ids.fileId] });
    }
  }, [llmStatus, ids, qc]);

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
  const questions = useQuery({
    queryKey: ["questions", ids?.fileId],
    queryFn: () => getQuestions(ids!.fileId),
    enabled: !!ids && done,
  });
  const fuzzyKey = questions.data?.answers.find((a) => a.code === "fuzzy_key")?.value || undefined;

  const refreshReview = () => {
    if (!ids) return;
    for (const key of ["job", "profile", "issues", "diffs", "export", "questions"]) {
      void qc.invalidateQueries({ queryKey: [key, key === "job" ? ids.jobId : ids.fileId] });
    }
  };

  const doLogout = async () => {
    await logout();
    setIds(null);
    await qc.invalidateQueries({ queryKey: ["me"] });
  };

  if (me.isLoading) {
    return <div className="flex min-h-screen items-center justify-center text-slate-400">…</div>;
  }
  if (me.isError || !me.data) return <Login />;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">AI Data Cleaner</h1>
            <p className="text-sm text-slate-500">
              Итерация 5 — вход, лимиты, автоудаление
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            {ids && (
              <button onClick={() => setIds(null)} className="text-slate-500 hover:text-slate-800">
                Другой файл
              </button>
            )}
            <span className="text-slate-400">
              {me.data.user.email} · {me.data.user.plan}
            </span>
            <button onClick={() => void doLogout()} className="text-slate-500 hover:text-slate-800">
              Выйти
            </button>
          </div>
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
            <ConsentBar
              fileId={ids.fileId}
              consent={profile.data.file.llmConsent}
              status={profile.data.file.llmStatus}
              tokensUsed={profile.data.file.llmTokensUsed}
              onChanged={refreshReview}
            />
            {questions.data && (
              <QuestionsPanel
                fileId={ids.fileId}
                questions={questions.data.questions}
                columns={profile.data.columns}
                fuzzyKey={fuzzyKey}
                onChanged={refreshReview}
              />
            )}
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
