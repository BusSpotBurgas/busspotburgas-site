"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createChallengeAction, deleteChallengeAction } from "@/lib/challenges-actions";

type T = Record<string, string>;
type Row = { id: number; title: string; text: string; points: number; starts_on: string; ends_on: string; state: string };

/** Понеделник и неделя на текущата седмица (дати по софийско време). */
function thisWeek() {
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" }) + "T12:00:00Z");
  const dow = (today.getUTCDay() + 6) % 7; // пон = 0
  const mon = new Date(today.getTime() - dow * 864e5);
  const sun = new Date(mon.getTime() + 6 * 864e5);
  const f = (d: Date) => d.toISOString().slice(0, 10);
  return [f(mon), f(sun)];
}

export function AdminChallenges({ rows, models, t }: { rows: Row[]; models: { id: string; name: string }[]; t: T }) {
  const router = useRouter();
  const [mon, sun] = thisWeek();
  const empty = { title: "", description: "", kind: "vehicles", param: "", target: 3, points: 50, starts_on: mon, ends_on: sun };
  const [f, setF] = useState(empty);
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f, v: string | number) => setF((x) => ({ ...x, [k]: v }));
  const input = "w-full rounded-lg border border-line bg-canvas px-3 py-2";

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
        <h2 className="font-display text-lg font-bold">＋ {t.new}</h2>
        <input className={input} placeholder={t.titlePh} maxLength={80} value={f.title} onChange={(e) => set("title", e.target.value)} />
        <textarea className={input} placeholder={t.descPh} maxLength={300} rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-semibold">{t.kind}</span>
            <select className={input} value={f.kind} onChange={(e) => setF((x) => ({ ...x, kind: e.target.value, param: e.target.value === "kind" ? "interior" : e.target.value === "model" ? models[0]?.id ?? "" : "" }))}>
              {["vehicles", "model", "line", "kind", "night"].map((k) => (
                <option key={k} value={k}>
                  {t[`k_${k}`]}
                </option>
              ))}
            </select>
          </label>
          {f.kind === "model" && (
            <label className="text-sm">
              <span className="mb-1 block font-semibold">{t.model}</span>
              <select className={input} value={f.param} onChange={(e) => set("param", e.target.value)}>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {f.kind === "line" && (
            <label className="text-sm">
              <span className="mb-1 block font-semibold">{t.line}</span>
              <input className={input} maxLength={12} placeholder="Б1, 15, 7А…" value={f.param} onChange={(e) => set("param", e.target.value)} />
            </label>
          )}
          {f.kind === "kind" && (
            <label className="text-sm">
              <span className="mb-1 block font-semibold">{t.photoKind}</span>
              <select className={input} value={f.param} onChange={(e) => set("param", e.target.value)}>
                {["interior", "cab", "depot", "exterior"].map((k) => (
                  <option key={k} value={k}>
                    {t[`pk_${k}`]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="text-sm">
            <span className="mb-1 block font-semibold">{t.target}</span>
            <input type="number" min={1} max={100} className={input} value={f.target} onChange={(e) => set("target", Number(e.target.value))} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">{t.points}</span>
            <input type="number" min={1} max={1000} className={input} value={f.points} onChange={(e) => set("points", Number(e.target.value))} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">{t.from}</span>
            <input type="date" className={input} value={f.starts_on} onChange={(e) => set("starts_on", e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold">{t.to}</span>
            <input type="date" className={input} value={f.ends_on} onChange={(e) => set("ends_on", e.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={f.title.trim().length < 3 || pending}
            onClick={() =>
              start(async () => {
                const r = await createChallengeAction(f);
                if ("error" in r) setMsg(r.error === "dates" ? t.badDates : t.error);
                else {
                  setMsg(t.created);
                  setF(empty);
                  router.refresh();
                }
              })
            }
            className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
          >
            {t.create}
          </button>
          {msg && <span className="text-sm">{msg}</span>}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold">{t.list}</h2>
        {rows.length === 0 && <p className="text-sm text-muted">{t.none}</p>}
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-card border border-line bg-surface p-3 shadow-card">
              <div className="min-w-0">
                <p className="font-semibold">
                  {r.title} <span className="text-sm text-sea-600">+{r.points}</span>
                </p>
                <p className="text-sm text-muted">{r.text}</p>
                <p className="text-xs text-muted">
                  {r.starts_on} → {r.ends_on} · {r.state}
                </p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  confirm(t.confirmDel) &&
                  start(async () => {
                    await deleteChallengeAction(r.id);
                    router.refresh();
                  })
                }
                className="rounded-lg px-3 py-1.5 text-sm font-semibold text-scrapped hover:bg-scrapped/10"
              >
                {t.del}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
