import { useRef, useState } from "react";
import { uploadFile } from "../lib/api";

export function Uploader({ onUploaded }: { onUploaded: (r: { jobId: string; fileId: string }) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handle = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await uploadFile(file);
      onUploaded(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить файл.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx"
        className="hidden"
        onChange={(e) => void handle(e.target.files?.[0])}
      />
      <p className="text-sm text-slate-600">Загрузите CSV или XLSX (до 20 МБ)</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
      >
        {busy ? "Загрузка…" : "Выбрать файл"}
      </button>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
