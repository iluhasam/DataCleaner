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

export interface AuthUser {
  id: string;
  email: string;
  plan: "free" | "paid";
}

/** All requests send the session cookie (credentials: include). */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { credentials: "include", ...init });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    const err = new Error(body.error ?? `Ошибка запроса (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as T;
}

function jsonBody(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

// ── Auth ──
export const requestMagicLink = (email: string) =>
  request<{ sent: boolean; devLink?: string }>("/auth/request", jsonBody("POST", { email }));
export const verifyToken = (token: string) =>
  request<{ user: AuthUser }>("/auth/verify", jsonBody("POST", { token }));
export const getMe = () => request<{ user: AuthUser }>("/auth/me");
export const logout = () => request<{ ok: boolean }>("/auth/logout", { method: "POST" });

// ── Health ──
export const fetchHealth = () => request<HealthResponse>("/health");

// ── Files ──
export async function uploadFile(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append("file", file);
  return request<UploadResponse>("/files", { method: "POST", body: form });
}
export const getJob = (jobId: string) => request<JobProgress>(`/jobs/${jobId}`);
export const getProfile = (fileId: string) => request<FileProfile>(`/files/${fileId}/profile`);
export const getRows = (fileId: string, offset: number, limit: number) =>
  request<RowsPage>(`/files/${fileId}/rows?offset=${offset}&limit=${limit}`);

export const getIssues = (fileId: string) => request<IssueSummary>(`/files/${fileId}/issues`);
export const getDiffs = (fileId: string, status?: string) =>
  request<Diff[]>(`/files/${fileId}/diffs?${status ? `status=${status}&` : ""}limit=1000`);
export const reviewDiffs = (fileId: string, body: DiffReviewRequest) =>
  request<DiffReviewResponse>(`/files/${fileId}/diffs`, jsonBody("PATCH", body));

export const startExport = (fileId: string) =>
  request(`/files/${fileId}/export`, { method: "POST" });
export const getExport = (fileId: string) => request<ExportInfo>(`/files/${fileId}/export`);
export const downloadUrl = (fileId: string, which: "clean" | "report") =>
  `${API_URL}/files/${fileId}/download?which=${which}`;

export const setConsent = (fileId: string, consent: boolean) =>
  request(`/files/${fileId}/consent`, jsonBody("POST", { consent }));

export const getQuestions = (fileId: string) =>
  request<FileQuestions>(`/files/${fileId}/questions`);
export const answer = (fileId: string, body: AnswerRequest) =>
  request(`/files/${fileId}/answers`, jsonBody("POST", body));
