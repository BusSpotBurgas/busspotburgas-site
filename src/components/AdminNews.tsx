"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelNewsAction, scheduleNewsAction, sendNewsAction, testNewsAction } from "@/lib/news-actions";
import { notifText } from "@/lib/notif-text";

type T = { placeholder: string; send: string; confirm: string; confirmOne: string; sent: string; sentOne: string; error: string; preview: string; to: string; everyone: string; filter: string };

export function AdminNews({ t, users, initialTo = "", today }: { today: string; t: T; users: { id: string; name: string }[]; initialTo?: string }) {
  const [text, setText] = useState("");
  const [to, setTo] = useState(initialTo);
  const [q, setQ] = useState("");
  const shown = users.filter((u) => u.id === to || u.name.toLowerCase().includes(q.trim().toLowerCase()));
  const toName = users.find((u) => u.id === to)?.name;
  const router = useRouter();
  const [later, setLater] = useState(false);
  const [day, setDay] = useState(today);
  const [hour, setHour] = useState("18");
  const [min, setMin] = useState("00");
  const planned = later && !to;
  const [email, setEmail] = useState(false);
  const [msg, setMsg] = useState<string>();
  const schedule = () =>
    start(async () => {
      const r = await scheduleNewsAction(text, day, `${hour}:${min}`, email).catch(() => ({ error: "generic" }));
      if ("error" in r) return setMsg(r.error === "past" ? "Този час вече е минал. Избери по-късен." : r.error === "time" ? "Провери датата." : t.error);
      setMsg(`Насрочено за ${day.split("-").reverse().join(".")} в ${hour}:${min}${email ? ", и на имейл" : ""}.`);
      setText("");
      setEmail(false);
      router.refresh();
    });
  const [pending, start] = useTransition();
  const [testing, startTest] = useTransition();
  const [tested, setTested] = useState<string>();
  const test = () =>
    startTest(async () => {
      const r = await testNewsAction(text, Boolean(to)).catch(() => ({ error: "generic" }));
      setTested("error" in r ? t.error : r.devices ? "Пратено само на теб. Виж телефона си." : "Пратено само на теб, в камбанката. На телефона няма да дойде, защото не си разрешил/а известията.");
    });
  return (
    <div className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className="mb-1 block text-sm font-medium">{t.to}</span>
          <select value={to} onChange={(e) => setTo(e.target.value)} className="w-full rounded-lg border border-line bg-canvas px-3 py-2">
            <option value="">📢 {t.everyone}</option>
            {shown.map((u) => (
              <option key={u.id} value={u.id}>✉️ {u.name}</option>
            ))}
          </select>
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-sm font-medium">&nbsp;</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.filter} className="w-full rounded-lg border border-line bg-canvas px-3 py-2" />
        </label>
      </div>
      <textarea
        value={text}
        maxLength={300}
        rows={4}
        placeholder={t.placeholder}
        onChange={(e) => { setText(e.target.value); setTested(undefined); }}
        className="w-full rounded-lg border border-line bg-canvas px-3 py-2"
      />
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{text.length}/300</span>
      </div>
      {text.trim() && (
        <PhonePreview title={t.preview} text={text} personal={Boolean(to)}>
          <button type="button" disabled={text.trim().length < 3 || testing || pending} onClick={test} className="min-h-11 rounded-lg border border-line bg-surface px-4 text-sm font-semibold disabled:opacity-40">
            {testing ? "Пращам…" : "Прати само на мен"}
          </button>
          {tested && <p role="status" className="text-sm">{tested}</p>}
        </PhonePreview>
      )}
      {!to && (
        <div className="space-y-2 rounded-lg bg-canvas p-3">
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} className="size-5 shrink-0 accent-sea-500" />
            ✉️ Прати я и на имейл
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} className="size-5 accent-sea-500" />
            📅 Изпрати по-късно
          </label>
          {later && (
            <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
              <input type="date" aria-label="Дата" value={day} min={today} onChange={(e) => setDay(e.target.value)} className="min-w-0 rounded-lg border border-line bg-surface px-3 py-2" />
              <select aria-label="Час" value={hour} onChange={(e) => setHour(e.target.value)} className="rounded-lg border border-line bg-surface px-2 py-2">
                {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0")).map((h) => <option key={h}>{h}</option>)}
              </select>
              <select aria-label="Минути" value={min} onChange={(e) => setMin(e.target.value)} className="rounded-lg border border-line bg-surface px-2 py-2">
                {["00", "15", "30", "45"].map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={text.trim().length < 3 || pending}
          onClick={() =>
            planned ? schedule() : confirm(toName ? t.confirmOne.replace("{name}", toName) : email ? `${t.confirm} Ще отиде и на имейл.` : t.confirm) &&
            start(async () => {
              const r = await sendNewsAction(text, to || undefined, !to && email);
              if ("error" in r) setMsg(t.error);
              else {
                setMsg(toName ? t.sentOne.replace("{name}", toName) : t.sent.replace("{n}", String(r.count)));
                setText("");
                setEmail(false);
                router.refresh();
              }
            })
          }
          className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          {to ? "✉️" : planned ? "📅" : "📢"} {pending ? "…" : planned ? "Насрочи" : t.send}
        </button>
        {msg && <span className="text-sm">{msg}</span>}
      </div>
    </div>
  );
}

/** Как ще изглежда известието на заключен телефон. Текстът е същият, който праща сървърът. */
function PhonePreview({ title, text, personal, children }: { title: string; text: string; personal: boolean; children: React.ReactNode }) {
  const clean = text.replace(/\s+/g, " ").trim();
  const body = notifText(personal ? "message" : "news", { text: clean.slice(0, personal ? 140 : 300) }, "bg");
  return (
    <div className="space-y-3 rounded-lg bg-canvas p-3">
      <p className="text-sm font-semibold">{title}</p>
      <div className="mx-auto max-w-sm overflow-hidden rounded-3xl bg-gradient-to-b from-sky-800 to-sky-600 px-3 pb-5 pt-4">
        <p className="num pb-4 text-center text-5xl font-semibold text-white" aria-hidden="true">18:00</p>
        <div className="flex items-start gap-3 rounded-2xl bg-white/90 p-3 text-slate-900 shadow">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 text-[15px] leading-snug">
            <p className="flex justify-between gap-2">
              <b>busspotburgas</b>
              <span className="text-sm text-slate-500">сега</span>
            </p>
            <p className="line-clamp-4 break-words">{body}</p>
          </div>
        </div>
      </div>
      <p className="text-xs text-muted">
        Приблизително е: всеки телефон го показва малко по-различно.
        {body.length > 90 && " Текстът е дълъг и на заключен екран краят може да не се вижда. Най-важното да е в началото."}
        {personal && clean.length > 140 && " На телефона идват първите 140 знака, цялото съобщение е в сайта."}
      </p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

/** Спира чакаща новина. */
export function CancelNews({ id }: { id: number }) {
  const router = useRouter();
  const [err, setErr] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => { setErr("error" in (await cancelNewsAction(id).catch(() => ({ error: "generic" })))); router.refresh(); })}
      className="min-h-11 shrink-0 rounded-xl bg-scrapped/10 px-4 text-sm font-semibold text-scrapped disabled:opacity-60"
    >
      {err ? "Не стана, опитай пак" : "Спри я"}
    </button>
  );
}
