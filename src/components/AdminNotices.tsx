"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createNoticeAction, deleteNoticeAction, stopNoticeAction } from "@/lib/notice-actions";
import { hasWords } from "@/lib/notice-title";
import { ClosedText } from "./ClosedSite";
import { NoticeBar, NoticeModal } from "./SiteNotices";

const ERR: Record<string, string> = {
  title: "Напиши заглавие с думи, само емоджи не стига.",
  link: "Връзката трябва да започва с / или https://",
  not_admin: "Влизането ти е изтекло. Влез пак с кода и опитай отново.",
};

type Kind = "maintenance" | "info" | "popup" | "closed";
const input = "w-full min-w-0 rounded-lg border border-line bg-canvas px-3 py-2 text-sm";

// Готови шаблони – един клик и формата е попълнена
const PRESETS: { label: string; kind: Kind; title: string; body: string; start: number; dur: number; block: boolean; link?: string; linkLabel?: string }[] = [
  { label: "🛠 Обновяване след 10 мин", kind: "maintenance", title: "🛠 Предстои обновяване на сайта", body: "Моля, не качвайте снимки в следващите минути – може да не се запишат. Всичко друго работи. Благодарим!", start: 0, dur: 25, block: false },
  { label: "⛔ Обновяване СЕГА (спира качването)", kind: "maintenance", title: "🛠 Сайтът се обновява", body: "Качването на снимки е спряно за малко. Всичко друго работи.", start: 0, dur: 15, block: true },
  { label: "🔒 Затвори целия сайт за 3 дни", kind: "closed", title: "Почиваме за празниците", body: "Сайтът е затворен за няколко дни. Благодарим ви за всички снимки!", start: 0, dur: 3 * 24 * 60, block: true },
  { label: "✨ „Какво ново“ за 2 седмици", kind: "popup", title: "✨ Сайтът е обновен!", body: "Виж какво ново има в сайта.", start: 0, dur: 14 * 24 * 60, block: false, link: "/updates", linkLabel: "Виж какво е новото →" },
  { label: "📢 Новина за 1 ден", kind: "info", title: "📢 Новина", body: "", start: 0, dur: 24 * 60, block: false },
];

const DURS = [
  [10, "10 мин"], [15, "15 мин"], [30, "30 мин"], [60, "1 час"], [180, "3 часа"], [24 * 60, "1 ден"], [2 * 24 * 60, "2 дни"], [3 * 24 * 60, "3 дни"], [7 * 24 * 60, "1 седмица"], [14 * 24 * 60, "2 седмици"],
] as const;
const STARTS = [[0, "Веднага"], [5, "След 5 мин"], [10, "След 10 мин"], [15, "След 15 мин"], [30, "След 30 мин"], [60, "След 1 час"], [180, "След 3 часа"], [360, "След 6 часа"], [720, "След 12 часа"], [1440, "След 1 ден"]] as const;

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
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {([
          ["maintenance", "🛠 Обновяване", "жълта лента + прозорец"],
          ["info", "📢 Съобщение", "синя лента горе"],
          ["popup", "✨ Прозорец", "веднъж на човек, с копче"],
          ["closed", "🔒 Затвори сайта", "влизат само админите"],
        ] as const).map(([k, l, d]) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-xl border p-3 text-left text-sm ${kind === k ? "border-sea-500 bg-sea-50" : "border-line"}`}>
            <b>{l}</b>
            <span className="block text-xs text-muted">{d}</span>
          </button>
        ))}
      </div>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Заглавие" className={input} />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} rows={2} placeholder="Текст (по желание)" className={input} />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
      {kind !== "closed" && <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input value={link} onChange={(e) => setLink(e.target.value)} maxLength={300} placeholder="Връзка за копче (по желание), напр. /updates" className={input} />
        <input value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} maxLength={40} placeholder="Надпис на копчето" className={input} />
      </div>}
      {kind !== "closed" && <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} className="size-4.5 accent-sea-500" />
        🚫 Спри качването на снимки, докато стои съобщението (админите пак могат)
      </label>}
      <Preview kind={kind} title={title} body={body} link={link} linkLabel={linkLabel} start={start} dur={dur} block={block} />

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || !hasWords(title)}
          onClick={() => {
            if (kind === "closed" && !confirm(`Да затворя ли целия сайт (${start ? STARTS.find(([v]) => v === start)?.[1].toLowerCase() : "веднага"}, за ${DURS.find(([v]) => v === dur)?.[1]})? Дотогава влизат само админите.`)) return;
            run(async () => {
              const closing = kind === "closed";
              const r = await createNoticeAction({ kind, title, body, linkUrl: closing ? "" : link, linkLabel: closing ? "" : linkLabel, startInMin: start, durationMin: dur, blockUploads: block });
              if ("error" in r) return setMsg({ ok: false, t: ERR[r.error] ?? "Не се записа. Опитай пак след малко." });
              setMsg({ ok: true, t: closing ? "Готово ✔ Можеш да го отвориш по всяко време от списъка долу." : "Пуснато ✔ – до минута излиза при всички." });
              router.refresh();
            });
          }}
          className="rounded-xl bg-sea-500 px-5 py-2.5 font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          {pending ? "…" : kind === "closed" ? "🔒 Затвори сайта" : "Пусни съобщението"}
        </button>
        {!hasWords(title) && <span className="text-sm text-muted">✏️ Първо напиши заглавие с думи.</span>}
        {msg && <span className={`text-sm ${msg.ok ? "text-run" : "text-red-600"}`}>{msg.t}</span>}
      </div>
    </section>
  );
}

/** closed: само за „Затворен сайт“ – минало затваряне не се трие, защото пази поредните дни на хората */
export function NoticeButtons({ id, active, closed }: { id: number; active: boolean; closed?: "live" | "soon" | "past" }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  const act = (fn: () => Promise<unknown>) => run(async () => { await fn(); router.refresh(); });
  return (
    <span className="flex gap-3 text-sm font-semibold">
      {active && closed !== "soon" && (
        <button type="button" disabled={pending} onClick={() => act(() => stopNoticeAction(id))} className="text-amber-700 hover:underline">
          {closed ? "🔓 Отвори сайта сега" : "⏹ Спри сега"}
        </button>
      )}
      {(!closed || closed === "soon") && (
        <button type="button" disabled={pending} onClick={() => confirm(closed ? "Да откажа ли затварянето?" : "Да изтрия ли съобщението?") && act(() => deleteNoticeAction(id))} className="text-red-600 hover:underline">
          {closed ? "Откажи затварянето" : "Изтрий"}
        </button>
      )}
    </span>
  );
}

/** Преглед: как ще изглежда съобщението на телефон – с лентата горе и прозореца */
function Preview({ kind, title, body, link, linkLabel, start, dur, block }: { kind: Kind; title: string; body: string; link: string; linkLabel: string; start: number; dur: number; block: boolean }) {
  // часът се взима в браузъра (след показване) и се обновява на всеки 30 сек
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const base = now ?? 0;
  const starts = new Date(base + start * 60000);
  const ends = new Date(starts.getTime() + dur * 60000);
  const n = { kind, title: title.trim() || "Заглавие…", body: body.trim() || null, link_url: link.trim() || null, link_label: linkLabel.trim() || null, ends_at: ends.toISOString(), block_uploads: block };
  const t = (d: Date) => (now === null ? "…" : d.toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">👁 Така ще изглежда в сайта</p>
      <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-[1.6rem] border-[6px] border-ink bg-canvas shadow-lift">
        <div className="relative h-[460px] overflow-hidden">
          <div className="flex h-12 items-center justify-between border-b border-line bg-surface px-3">
            <span className="font-display text-[13px] font-extrabold">
              busspot<span className="text-sea-500">burgas</span>
            </span>
            <span className="text-sm text-muted">🔍 🔔 ☰</span>
          </div>
          {kind === "closed" && (
            <div className="absolute inset-0 z-10 grid place-content-center bg-surface p-5 text-center">
              <ClosedText n={n} lang="bg" />
            </div>
          )}
          {kind !== "popup" && kind !== "closed" && <NoticeBar n={n} lang="bg" inline />}
          <div className="space-y-2 p-3">
            <div className="h-4 w-2/3 rounded bg-line" />
            <div className="h-3 w-full rounded bg-line/70" />
            <div className="h-3 w-5/6 rounded bg-line/70" />
            <div className="mt-3 h-28 rounded-xl bg-line/60" />
            <div className="h-3 w-1/2 rounded bg-line/70" />
          </div>
          {kind !== "info" && kind !== "closed" && <NoticeModal n={n} lang="bg" inline />}
        </div>
      </div>
      <ul className="space-y-0.5 text-xs text-muted">
        <li>⏰ Излиза: <b className="text-ink">{start === 0 ? "веднага" : t(starts)}</b> · изчезва сам: <b className="text-ink">{t(ends)}</b></li>
        <li>
          {kind === "maintenance" && "🛠 Жълта лента горе на всяка страница + прозорец веднъж при всяко влизане."}
          {kind === "info" && "📢 Само синя лента горе, без прозорец."}
          {kind === "closed" && "🔒 Който отвори сайта, вижда само този екран. Админите влизат нормално. Отваря се сам или от копче „Отвори сайта сега“."}
          {kind === "popup" && "✨ Само прозорец, веднъж на човек (на устройство)."}
        </li>
        <li>{kind === "closed" ? "✅ Поредните дни на хората не се прекъсват." : block ? "🚫 Докато стои – никой освен админите не може да качва снимки." : "✅ Качването работи нормално."}</li>
        <li>📱 Хората, които вече са в сайта, го виждат до 1 минута.</li>
      </ul>
    </div>
  );
}
