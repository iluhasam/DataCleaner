import { useQuery } from "@tanstack/react-query";
import { fetchHealth } from "./lib/api";

function Dot({ ok }: { ok: boolean }) {
  return (
    <span
      className={`inline-block h-2.5 w-2.5 rounded-full ${ok ? "bg-green-500" : "bg-red-500"}`}
    />
  );
}

export function App() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 5000,
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">AI Data Cleaner</h1>
        <p className="mt-1 text-sm text-slate-500">Iteration 0 — skeleton is alive.</p>

        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-medium text-slate-700">Backend health</h2>

          {isLoading && <p className="mt-3 text-sm text-slate-500">Checking…</p>}
          {isError && (
            <p className="mt-3 text-sm text-red-600">API unreachable (is it running?)</p>
          )}

          {data && (
            <ul className="mt-3 space-y-2 text-sm">
              <li className="flex items-center gap-2">
                <Dot ok={data.status === "ok"} />
                <span>
                  Status: <strong>{data.status}</strong> · v{data.version} · up{" "}
                  {data.uptimeSeconds}s
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Dot ok={data.services.postgres} />
                <span>PostgreSQL</span>
              </li>
              <li className="flex items-center gap-2">
                <Dot ok={data.services.redis} />
                <span>Redis</span>
              </li>
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
