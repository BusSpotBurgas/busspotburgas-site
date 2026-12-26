"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { adminEditVehicleAction, adminFindDataAction, type FindBus, type FindData } from "@/lib/admin-find-actions";
import { adminSetStatusAction } from "@/lib/fleet-actions";
import type { Dictionary } from "@/lib/i18n";
import { AdminHolders } from "./AdminHolders";

type T = { holders: Dictionary["adminHolders"]; status: Record<string, string> };
const ORDER = ["run", "new", "stop", "service", "off", "scrapped"];
const btn = "inline-flex min-h-11 items-center rounded-xl border border-line bg-surface px-3 text-sm font-semibold hover:border-sea-300 aria-expanded:border-sea-500 aria-expanded:bg-sea-50";
const input = "w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2";

/** Номер на рейс или име → всичко за него с едно копче. */
export function AdminFind({ lang, t }: { lang: string; t: T }) {
  const [data, setData] = useState<FindData>();
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [busy, start] = useTransition();
  const load = () =>
    start(async () => {
      const r = await adminFindDataAction().catch(() => ({ error: "generic" }));
      if ("error" in r) setFailed(true);
      else {
        setFailed(false);
        setData(r);
      }
    });
  const k = q.trim().toLowerCase();
  const buses = k && data ? data.buses.filter((b) => b.fleet.startsWith(k) || (k.length > 2 && b.reg.toLowerCase().replace(/\s/g, "").includes(k.replace(/\s/g, "")))).sort((a, b) => Number(b.fleet === k) - Number(a.fleet === k) || Number(a.historic) - Number(b.historic)) : [];
  const people = k.length > 1 && data ? data.people.filter((p) => p.name.toLowerCase().includes(k)) : [];
  return (
    <section className="space-y-3 rounded-card border border-line bg-surface p-5 shadow-card">
      <label className="block">
        <span className="font-display text-lg font-bold">🔎 Намери рейс или спотър</span>
        <input
          type="search"
          value={q}
          onFocus={() => !data && !busy && load()}
          onChange={(e) => {
            setQ(e.target.value);
            if (!data && !busy) load();
          }}
          placeholder="Номер, рег. номер или име"
          autoComplete="off"
          className="mt-2 w-full rounded-xl border border-line bg-canvas px-3.5 py-3 text-lg outline-none focus:border-sea-400"
        />
      </label>
      {k && busy && !data && <p role="status" className="text-sm text-muted">Зареждам…</p>}
      {failed && <p role="alert" className="text-sm text-scrapped">Не се зареди. <button type="button" onClick={load} className="font-semibold underline">Опитай пак</button></p>}
      {k && data && !buses.length && !people.length && <p className="text-sm text-muted">{k.length < 2 && !/\d/.test(k) ? "Напиши поне две букви." : `Няма рейс или спотър „${q.trim()}“.`}</p>}
      {people.length > 0 && (
        <ul className="space-y-2">
          {people.slice(0, 6).map((p) => {
            const own = data!.buses.filter((b) => b.holders.some((h) => h.user_id === p.id));
            return (
              <li key={p.id} className="space-y-2 rounded-xl bg-canvas p-3">
                <p className="break-words font-bold">{p.name}</p>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/${lang}/admin/messages/${p.id}`} className={btn}>✉️ Прати съобщение</Link>
                  <Link href={`/${lang}/spotter/${p.id}`} className={btn}>📸 Профил и снимки</Link>
                </div>
                {own.length > 0 && (
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-muted">Титуляр на:</span>
                    {own.map((b) => <button key={b.fleet} type="button" onClick={() => setQ(b.fleet)} className={`${btn} num`}>{b.fleet}</button>)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {buses.length > 0 && (
        <ul className="space-y-2">
          {buses.slice(0, 6).map((b) => <Bus key={b.fleet} b={b} data={data!} lang={lang} t={t} reload={load} />)}
        </ul>
      )}
      {(buses.length > 6 || people.length > 6) && <p className="text-xs text-muted">Има още. Допиши, за да стесниш търсенето.</p>}
    </section>
  );
}

function Bus({ b, data, lang, t, reload }: { b: FindBus; data: FindData; lang: string; t: T; reload: () => void }) {
  const [open, setOpen] = useState<"holders" | "data">();
  const flip = (x: "holders" | "data") => setOpen(open === x ? undefined : x);
  return (
    <li className="space-y-2 rounded-xl bg-canvas p-3">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="num text-2xl font-bold">{b.fleet}</span>
        <span className="text-sm text-muted">{data.models.find((m) => m.id === b.model)?.name} · {t.status[b.status]}{b.reg && ` · ${b.reg}`}</span>
      </p>
      <p className="break-words text-sm">{b.holders.length ? <>Титуляр: <b>{b.holders.map((h) => h.name).join(", ")}</b></> : <span className="text-muted">Няма титуляр</span>}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-expanded={open === "holders"} onClick={() => flip("holders")} className={btn}>👤 Смени титуляр</button>
        <button type="button" aria-expanded={open === "data"} onClick={() => flip("data")} className={btn}>✏️ Поправи данни</button>
        <Link href={`/${lang}/bus/${b.fleet}`} className={btn}>📸 Виж снимките</Link>
      </div>
      {open === "holders" && <AdminHolders fleet={b.fleet} holders={b.holders} users={data.people} t={t.holders} onSaved={reload} />}
      {open === "data" && <EditBus key={`${b.status}${b.model}`} b={b} models={data.models} labels={t.status} onSaved={reload} />}
    </li>
  );
}

function EditBus({ b, models, labels, onSaved }: { b: FindBus; models: FindData["models"]; labels: Record<string, string>; onSaved: () => void }) {
  const [f, setF] = useState({ model: b.model, reg: b.reg, garage: b.garage, built: b.built, since: b.since });
  const [status, setStatus] = useState(b.status);
  const [msg, setMsg] = useState<{ ok: boolean; t: string }>();
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = () => {
    if (status === "scrapped" && b.status !== "scrapped" && !confirm(`${b.fleet} да стане „${labels.scrapped}“? Титулярите ѝ ще трябва да изберат друга кола.`)) return;
    start(async () => {
      const r = await adminEditVehicleAction(b.fleet, f).catch(() => ({ error: "generic" }));
      if ("error" in r) return setMsg({ ok: false, t: r.error === "year" ? "Годината трябва да е от 1950 до 2100." : r.error === "date" ? "Провери датата." : "Не се запази. Опитай пак." });
      if (status !== b.status) {
        const s = await adminSetStatusAction(b.fleet, status).catch(() => ({ error: "generic" }) as { ok?: boolean; error?: string });
        if (!s.ok) return setMsg({ ok: false, t: "Данните са запазени, но статусът не се смени." });
      }
      setMsg({ ok: true, t: "Запазено." });
      onSaved();
    });
  };
  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field t="Модел"><select value={f.model} onChange={set("model")} className={input}>{models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <Field t="Статус"><select value={status} onChange={(e) => setStatus(e.target.value)} className={input}>{ORDER.map((s) => <option key={s} value={s}>{labels[s]}</option>)}</select></Field>
        <Field t="Рег. номер"><input value={f.reg} maxLength={20} onChange={set("reg")} className={input} /></Field>
        <Field t="Гараж"><input value={f.garage} maxLength={60} onChange={set("garage")} className={input} /></Field>
        <Field t="Година на производство"><input value={f.built} maxLength={4} inputMode="numeric" onChange={set("built")} className={input} /></Field>
        <Field t="В движение от"><input type="date" value={f.since} onChange={set("since")} className={input} /></Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending} onClick={save} className="min-h-11 rounded-xl bg-sea-500 px-5 font-semibold text-white hover:bg-sea-600 disabled:opacity-60">{pending ? "Запазвам…" : "Запази"}</button>
        {msg && <span role="status" className={`text-sm ${msg.ok ? "text-run" : "text-scrapped"}`}>{msg.t}</span>}
      </div>
    </div>
  );
}

function Field({ t, children }: { t: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 text-sm">
      <span className="mb-1 block text-muted">{t}</span>
      {children}
    </label>
  );
}
