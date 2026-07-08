import type {
  AnswerRequest,
  Diff,
  DiffReviewRequest,
  DiffReviewResponse,
  ExportInfo,
  FileProfile,
  FileQuestions,
  HealthResponse,
  IssueSummary,
  JobProgress,
  RowsPage,
  UploadResponse,
} from "@adc/shared";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Ошибка запроса (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  return json<HealthResponse>(await fetch(`${API_URL}/health`));
}

export async function uploadFile(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append("file", file);
  return json<UploadResponse>(await fetch(`${API_URL}/files`, { method: "POST", body: form }));
}

export async function getJob(jobId: string): Promise<JobProgress> {
  return json<JobProgress>(await fetch(`${API_URL}/jobs/${jobId}`));
}

export async function getProfile(fileId: string): Promise<FileProfile> {
  return json<FileProfile>(await fetch(`${API_URL}/files/${fileId}/profile`));
}

export async function getRows(fileId: string, offset: number, limit: number): Promise<RowsPage> {
  return json<RowsPage>(
    await fetch(`${API_URL}/files/${fileId}/rows?offset=${offset}&limit=${limit}`),
  );
}

export async function getIssues(fileId: string): Promise<IssueSummary> {
  return json<IssueSummary>(await fetch(`${API_URL}/files/${fileId}/issues`));
}

export async function getDiffs(fileId: string, status?: string): Promise<Diff[]> {
  const qs = status ? `?status=${status}&limit=1000` : "?limit=1000";
  return json<Diff[]>(await fetch(`${API_URL}/files/${fileId}/diffs${qs}`));
}

export async function reviewDiffs(
  fileId: string,
  body: DiffReviewRequest,
): Promise<DiffReviewResponse> {
  return json<DiffReviewResponse>(
    await fetch(`${API_URL}/files/${fileId}/diffs`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

export async function startExport(fileId: string): Promise<void> {
  await json(await fetch(`${API_URL}/files/${fileId}/export`, { method: "POST" }));
}

export async function getExport(fileId: string): Promise<ExportInfo> {
  return json<ExportInfo>(await fetch(`${API_URL}/files/${fileId}/export`));
}

export function downloadUrl(fileId: string, which: "clean" | "report"): string {
  return `${API_URL}/files/${fileId}/download?which=${which}`;
}

export async function setConsent(fileId: string, consent: boolean): Promise<void> {
  await json(
    await fetch(`${API_URL}/files/${fileId}/consent`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent }),
    }),
  );
}

export async function getQuestions(fileId: string): Promise<FileQuestions> {
  return json<FileQuestions>(await fetch(`${API_URL}/files/${fileId}/questions`));
}

export async function answer(fileId: string, body: AnswerRequest): Promise<void> {
  await json(
    await fetch(`${API_URL}/files/${fileId}/answers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}
