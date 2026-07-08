import { useState } from "react";
import { requestMagicLink } from "../lib/api";

export function Login() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await requestMagicLink(email.trim());
      setSent(true);
      setDevLink(r.devLink ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось отправить ссылку.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-8">
        <h1 className="text-xl font-semibold">AI Data Cleaner</h1>
        <p className="mt-1 text-sm text-slate-500">
          Вход по ссылке на email — без паролей. Ваши данные не обучают модели и удаляются через 7 дней.
        </p>

        {sent ? (
          <div className="mt-6 space-y-3">
            <p className="text-sm text-slate-700">
              Мы отправили ссылку для входа на <strong>{email}</strong>.
            </p>
            {devLink && (
              <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                Режим разработки (письмо не отправлено):{" "}
                <a href={devLink} className="font-medium underline">
                  войти по ссылке
                </a>
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="mt-6 space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {busy ? "Отправляем…" : "Получить ссылку для входа"}
            </button>
            {error && <p className="text-sm text-red-600">{error}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
