"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reportVehicleAction, resolveVehicleReportAction } from "@/lib/vehicle-report-actions";

const FIELDS: { k: string; bg: string; en: string }[] = [
  { k: "model", bg: "Модел", en: "Model" },
  { k: "year", bg: "Година на производство", en: "Year built" },
  { k: "reg", bg: "Рег. номер", en: "Reg. number" },
  { k: "garage", bg: "Гараж / депо", en: "Depot" },
  { k: "status", bg: "Статус (в движение, спряна, бракувана…)", en: "Status" },
  { k: "since", bg: "В движение от", en: "In service since" },
  { k: "tech", bg: "Технически данни (дължина, врати, места, гориво)", en: "Technical data" },
  { k: "other", bg: "Друго", en: "Other" },
];

/** ⚠️ „Има грешка в данните“ на страницата на колата */
export function ReportVehicle({ fleet, lang }: { fleet: string; lang: string }) {
  const bg = lang !== "en";
  const [open, setOpen] = useState(false);
  const [field, setField] = useState("year");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string }>();
  const [pending, run] = useTransition();
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold text-amber-700 hover:underline">
        ⚠️ {bg ? "Има грешка в данните?" : "Wrong data?"}
      </button>
    );
  return (
    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
      <p className="text-sm font-bold">⚠️ {bg ? `Съобщи за грешка в данните на ${fleet}` : `Report wrong data for ${fleet}`}</p>
      <select aria-label={bg ? "Кое е грешно" : "What is wrong"} value={field} onChange={(e) => setField(e.target.value)} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
        {FIELDS.map((f) => (
          <option key={f.k} value={f.k}>
            {bg ? f.bg : f.en}
          </option>
        ))}
      </select>
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={2} placeholder={bg ? "Какво е правилното? (напр. „Произведена е 2019, не 2018“)" : "What is correct?"} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm" />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const r = await reportVehicleAction(fleet, field, text);
              if ("error" in r)
                return setMsg({ ok: false, t: r.error === "short" ? (bg ? "Напиши какво е грешно." : "Describe the problem.") : r.error === "rate_limit" ? (bg ? "Стига за днес 🙂" : "Enough for today.") : r.error === "login" ? (bg ? "Влез в профила си." : "Log in first.") : bg ? "Не стана." : "Failed." });
              setText("");
              setMsg({ ok: true, t: bg ? "Изпратено на админите ✔ Благодарим!" : "Sent to the admins ✔ Thanks!" });
            })
          }
          className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-50"
        >
          {pending ? "…" : bg ? "Изпрати" : "Send"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-muted hover:underline">
          {bg ? "Затвори" : "Close"}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-run" : "text-scrapped"}`}>{msg.t}</span>}
      </div>
    </div>
  );
}

/** Админ: оправено / няма грешка */
export function ResolveReport({ id }: { id: number }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, run] = useTransition();
  const act = (status: "done" | "rejected") => run(async () => (await resolveVehicleReportAction(id, status, note), router.refresh()));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Бележка (по желание)" className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-2 py-1 text-sm" />
      <button type="button" disabled={pending} onClick={() => act("done")} className="rounded-lg bg-run px-3 py-1 text-sm font-bold text-white">
        ✓ Оправено
      </button>
      <button type="button" disabled={pending} onClick={() => act("rejected")} className="rounded-lg bg-canvas px-3 py-1 text-sm font-bold text-muted ring-1 ring-line">
        Няма грешка
      </button>
    </div>
  );
}
