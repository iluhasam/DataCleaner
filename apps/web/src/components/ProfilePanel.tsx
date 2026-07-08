import type { FileProfile } from "@adc/shared";

const TYPE_LABEL: Record<string, string> = {
  string: "текст",
  number: "число",
  date: "дата",
  email: "email",
  phone: "телефон",
  unknown: "—",
};

export function ProfilePanel({ profile }: { profile: FileProfile }) {
  const { file, columns } = profile;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-lg font-semibold">{file.originalFilename}</h2>
        <span className="text-sm text-slate-500">
          {file.rowCount ?? 0} строк · {columns.length} колонок
          {file.encoding ? ` · ${file.encoding}` : ""}
          {file.delimiter ? ` · разделитель «${file.delimiter}»` : ""}
        </span>
      </div>

      {file.warnings.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-medium text-amber-800">Предупреждения при разборе</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-amber-700">
            {file.warnings.map((w, i) => (
              <li key={i}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {columns.map((c) => (
          <span
            key={c.position}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs"
            title={c.sampleValues.join(", ")}
          >
            <span className="font-medium text-slate-700">{c.name}</span>
            <span className="text-slate-400">{TYPE_LABEL[c.inferredType] ?? c.inferredType}</span>
            {c.semanticType && (
              <span className="rounded bg-violet-100 px-1 text-violet-700">ИИ: {c.semanticType}</span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
