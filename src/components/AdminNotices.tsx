"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createNoticeAction, deleteNoticeAction, stopNoticeAction } from "@/lib/notice-actions";

type Kind = "maintenance" | "info" | "popup";
const input = "w-full min-w-0 rounded-lg border border-line bg-canvas px-3 py-2 text-sm";

// Готови шаблони – един клик и формата е попълнена
const PRESETS: { label: string; kind: Kind; title: string; body: string; start: number; dur: number; block: boolean; link?: string; linkLabel?: string }[] = [
  { label: "🛠 Обновяване след 10 мин", kind: "maintenance", title: "🛠 Предстои обновяване на сайта", body: "Моля, не качвайте снимки в следващите минути – може да не се запишат. Всичко друго работи. Благодарим!", start: 0, dur: 25, block: false },
  { label: "⛔ Обновяване СЕГА (спира качването)", kind: "maintenance", title: "🛠 Сайтът се обновява", body: "Качването на снимки е спряно за малко. Всичко друго работи.", start: 0, dur: 15, block: true },
  { label: "✨ „Какво ново“ за 2 седмици", kind: "popup", title: "✨ Сайтът е обновен!", body: "Виж какво ново има в сайта.", start: 0, dur: 14 * 24 * 60, block: false, link: "/updates", linkLabel: "Виж какво е новото →" },
  { label: "📢 Новина за 1 ден", kind: "info", title: "📢 ", body: "", start: 0, dur: 24 * 60, block: false },
];

const DURS = [
  [10, "10 мин"], [15, "15 мин"], [30, "30 мин"], [60, "1 час"], [180, "3 часа"], [24 * 60, "1 ден"], [3 * 24 * 60, "3 дни"], [7 * 24 * 60, "1 седмица"], [14 * 24 * 60, "2 седмици"],
] as const;
const STARTS = [[0, "Веднага"], [5, "След 5 мин"], [10, "След 10 мин"], [15, "След 15 мин"], [30, "След 30 мин"], [60, "След 1 час"]] as const;

export function NoticeForm() {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("maintenance");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [start, setStart] = useState(0);
  const [dur, setDur] = useState(15);
  const [block, setBlock] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string }>();
  const [pending, run] = useTransition();
  const preset = (p: (typeof PRESETS)[number]) => {
    setKind(p.kind);
    setTitle(p.title);
    setBody(p.body);
    setStart(p.start);
    setDur(p.dur);
    setBlock(p.block);
    setLink(p.link ?? "");
    setLinkLabel(p.linkLabel ?? "");
    setMsg(undefined);
  };
  return (
    <section className="space-y-3 rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="font-display text-lg font-bold">➕ Ново съобщение</h2>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => preset(p)} className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold hover:border-sea-300">
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {([
          ["maintenance", "🛠 Обновяване", "жълта лента + прозорец"],
          ["info", "📢 Съобщение", "синя лента горе"],
          ["popup", "✨ Прозорец", "веднъж на човек, с копче"],
        ] as const).map(([k, l, d]) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-xl border p-3 text-left text-sm ${kind === k ? "border-sea-500 bg-sea-50" : "border-line"}`}>
            <b>{l}</b>
            <span className="block text-xs text-muted">{d}</span>
          </button>
        ))}
      </div>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Заглавие" className={input} />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} rows={2} placeholder="Текст (по желание)" className={input} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          <span className="mb-1 block text-muted">Кога да излезе</span>
          <select value={start} onChange={(e) => setStart(Number(e.target.value))} className={input}>
            {STARTS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted">Колко време да стои</span>
          <select value={dur} onChange={(e) => setDur(Number(e.target.value))} className={input}>
            {DURS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={link} onChange={(e) => setLink(e.target.value)} maxLength={300} placeholder="Връзка за копче (по желание), напр. /updates" className={input} />
        <input value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} maxLength={40} placeholder="Надпис на копчето" className={input} />
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} className="size-4.5 accent-sea-500" />
        🚫 Спри качването на снимки, докато стои съобщението (админите пак могат)
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || title.trim().length < 2}
          onClick={() =>
            run(async () => {
              const r = await createNoticeAction({ kind, title, body, linkUrl: link, linkLabel, startInMin: start, durationMin: dur, blockUploads: block });
              if ("error" in r) return setMsg({ ok: false, t: r.error === "link" ? "Връзката трябва да започва с / или https://" : "Нещо се обърка." });
              setMsg({ ok: true, t: "Пуснато ✔ – до минута излиза при всички." });
              router.refresh();
            })
          }
          className="rounded-xl bg-sea-500 px-5 py-2.5 font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          {pending ? "…" : "Пусни съобщението"}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-run" : "text-red-600"}`}>{msg.t}</span>}
      </div>
    </section>
  );
}

export function NoticeButtons({ id, active }: { id: number; active: boolean }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  const act = (fn: () => Promise<unknown>) => run(async () => { await fn(); router.refresh(); });
  return (
    <span className="flex gap-3 text-sm font-semibold">
      {active && (
        <button type="button" disabled={pending} onClick={() => act(() => stopNoticeAction(id))} className="text-amber-700 hover:underline">
          ⏹ Спри сега
        </button>
      )}
      <button type="button" disabled={pending} onClick={() => confirm("Да изтрия ли съобщението?") && act(() => deleteNoticeAction(id))} className="text-red-600 hover:underline">
        Изтрий
      </button>
    </span>
  );
}
