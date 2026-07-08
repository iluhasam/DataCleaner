import { useState } from "react";
import type { LlmStatus } from "@adc/shared";
import { setConsent } from "../lib/api";

const STATUS_TEXT: Record<LlmStatus, string> = {
  idle: "",
  running: "ИИ обрабатывает данные…",
  ready: "ИИ: предложения готовы",
  skipped: "ИИ выключен или не настроен на сервере",
  failed: "ИИ: ошибка",
};

export function ConsentBar({
  fileId,
  consent,
  status,
  tokensUsed,
  onChanged,
}: {
  fileId: string;
  consent: boolean;
  status: LlmStatus;
  tokensUsed: number;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const toggle = async (checked: boolean) => {
    setBusy(true);
    try {
      await setConsent(fileId, checked);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={consent}
          disabled={busy}
          onChange={(e) => void toggle(e.target.checked)}
          className="mt-0.5 h-4 w-4"
        />
        <span className="text-sm text-violet-900">
          Использовать ИИ для классификации колонок и нормализации текста (города, должности).
          <span className="block text-xs text-violet-700">
            Данные уходят LLM-провайдеру. PII-колонки (ФИО, email, телефон) не отправляются. Модели не
            обучаются на ваших данных.
          </span>
        </span>
      </label>
      {consent && status !== "idle" && (
        <p className="mt-2 pl-7 text-xs text-violet-700">
          {STATUS_TEXT[status]}
          {status === "ready" && tokensUsed > 0 ? ` · ${tokensUsed} токенов` : ""}
        </p>
      )}
    </div>
  );
}
