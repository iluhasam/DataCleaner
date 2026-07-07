import type { HealthResponse } from "@adc/shared";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/health`);
  // /health returns 503 when degraded — still a valid JSON body we want to show.
  return (await res.json()) as HealthResponse;
}
