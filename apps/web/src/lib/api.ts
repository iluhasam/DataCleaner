import type {
  FileProfile,
  HealthResponse,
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
