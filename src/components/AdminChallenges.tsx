"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { challengeText } from "@/lib/challenge-text";
import { createChallengeAction, deleteChallengeAction, updateChallengeAction } from "@/lib/challenges-actions";

type T = Record<string, string>;
type Row = {
  id: number;
  title: string;
  participants?: { name: string; approved: number; pending: number; rejected: number; done: boolean }[];
  description: string;
  kind: string;
  param: string;
  target: number;
  text: string;
  points: number;
  starts_on: string;
  ends_on: string;
  state: string;
};

/** Понеделник и неделя на текущата седмица (дати по софийско време). */
function thisWeek() {
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" }) + "T12:00:00Z");
  const dow = (today.getUTCDay() + 6) % 7; // пон = 0
  const mon = new Date(today.getTime() - dow * 864e5);
  const sun = new Date(mon.getTime() + 6 * 864e5);
  const f = (d: Date) => d.toISOString().slice(0, 10);
  return [f(mon), f(sun)];
}

/** Готови шаблони за бързо създаване */
function presets() {
  const day = (plus: number) => {
    const d = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" }) + "T12:00:00Z");
    return new Date(d.getTime() + plus * 864e5).toISOString().slice(0, 10);
  };
  const [mon, sun] = thisWeek();
  const sat = new Date(new Date(sun + "T12:00:00Z").getTime() - 864e5).toISOString().slice(0, 10);
  return [
    { label: "🗓 Мисия утре: линия…", f: { title: "Мисия на деня: линия ", description: "Снимай кола на тази линия утре.", kind: "line", param: "", target: 1, points: 15, starts_on: day(1), ends_on: day(1) } },
    { label: "🗓 Мисия днес: линия…", f: { title: "Мисия на деня: линия ", description: "Снимай кола на тази линия днес.", kind: "line", param: "", target: 1, points: 15, starts_on: day(0), ends_on: day(0) } },
    { label: "🌙 Нощна снимка (седмица)", f: { title: "Нощна снимка", description: "Снимай автобус нощем тази седмица.", kind: "night", param: "", target: 1, points: 30, starts_on: mon, ends_on: sun } },
    { label: "🚌 Модел на седмицата", f: { title: "Модел на седмицата", description: "Снимай 3 различни коли от този модел.", kind: "model", param: "", target: 3, points: 50, starts_on: mon, ends_on: sun } },
    { label: "🪑 Отвътре (седмица)", f: { title: "Снимай отвътре", description: "Снимай салона на 2 различни коли.", kind: "kind", param: "interior", target: 2, points: 30, starts_on: mon, ends_on: sun } },
    { label: "📸 5 коли за уикенда", f: { title: "Уикенд маратон", description: "Снимай 5 различни коли събота и неделя.", kind: "vehicles", param: "", target: 5, points: 40, starts_on: sat, ends_on: sun } },
  ];
}

export function AdminChallenges({ rows, models, t }: { rows: Row[]; models: { id: string; name: string }[]; t: T }) {
  const router = useRouter();
  const [mon, sun] = thisWeek();
  const empty = { title: "", description: "", kind: "vehicles", param: "", target: 3, points: 50, starts_on: mon, ends_on: sun };
  const [f, setF] = useState(empty);
  const [editId, setEditId] = useState<number | null>(null);
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f, v: string | number) => setF((x) => ({ ...x, [k]: v }));
  const input = "w-full rounded-lg border border-line bg-canvas px-3 py-2";
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m.name])), [models]);
  const preview = challengeText({ kind: f.kind, param: f.param || null, target: f.target || 0 }, t, modelMap);

  const errText = (e: string) =>
    e === "dates" ? t.badDates : e === "title" ? t.errTitle : e === "param" ? t.errParam : e === "nums" ? t.errNums : t.error;

  const submit = () => {
    if (editId === null && !confirm(t.confirmCreate)) return;
    start(async () => {
      const r = editId === null ? await createChallengeAction(f) : await updateChallengeAction(editId, f);
      if ("error" in r) return setMsg(errText(r.error));
      setMsg([editId === null ? t.created : t.saved, r.awarded ? t.awardedN.replace("{n}", String(r.awarded)) : ""].filter(Boolean).join(" · "));
      setF(empty);
      setEditId(null);
      router.refresh();
    });
  };

  const edit = (r: Row) => {
    setEditId(r.id);
    setF({ title: r.title, description: r.description, kind: r.kind, param: r.param, target: r.target, points: r.points, starts_on: r.starts_on, ends_on: r.ends_on });
    setMsg(undefined);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-6">
      <section className={`space-y-3 rounded-card border bg-surface p-4 shadow-card ${editId !== null ? "border-sea-500" : "border-line"}`}>
        <h2 className="font-display text-lg font-bold">{editId !== null ? `✏️ ${t.editing.replace("{t}", rows.find((r) => r.id === editId)?.title ?? "")}` : `＋ ${t.new}`}</h2>
        {editId === null && (
          <div className="flex flex-wrap gap-2">
            <span className="w-full text-xs font-semibold text-muted">⚡ Бързо създаване – един клик попълва всичко, после само провери:</span>
            {presets().map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setF({ ...empty, ...p.f, param: p.f.kind === "model" ? models[0]?.id ?? "" : p.f.param });
                  setMsg(undefined);
                }}
                className="rounded-full border border-line bg-canvas px-3 py-1.5 text-sm font-semibold hover:border-sea-300"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
        <input className={input} placeholder={t.titlePh} maxLength={80} value={f.title} onChange={(e) => set("title", e.target.value)} />
        <textarea className={input} placeholder={t.descPh} maxLength={300} rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-semibold">{t.kind}</span>
            <select
              className={input}
              value={f.kind}
              onChange={(e) => setF((x) => ({ ...x, kind: e.target.value, param: e.target.value === "kind" ? "interior" : e.target.value === "model" ? models[0]?.id ?? "" : "" }))}
            >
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
        <div className="rounded-lg border border-dashed border-line bg-canvas p-3 text-sm">
          <p className="text-xs text-muted">{t.preview}</p>
          <p className="font-semibold">
            {f.title.trim() || "…"} <span className="text-sea-600">+{f.points || 0}</span>
          </p>
          <p>{preview}</p>
          {f.description.trim() && <p className="text-muted">{f.description.trim()}</p>}
          <p className="text-xs text-muted">
            📅 {f.starts_on} → {f.ends_on}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={f.title.trim().length < 3 || pending}
            onClick={submit}
            className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
          >
            {editId !== null ? t.save : t.create}
          </button>
          {editId !== null && (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setEditId(null);
                setF(empty);
                setMsg(undefined);
              }}
              className="rounded-lg px-4 py-2 font-semibold text-muted hover:bg-canvas"
            >
              {t.cancel}
            </button>
          )}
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
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs font-semibold text-sea-600">👥 Участници ({r.participants?.length ?? 0})</summary>
                  {!r.participants?.length ? (
                    <p className="mt-1 text-xs text-muted">Още никой не е отбелязал снимка.</p>
                  ) : (
                    <ul className="mt-1 space-y-0.5 text-xs">
                      {r.participants.map((p) => (
                        <li key={p.name}>
                          {p.done ? "🏅" : "▫️"} <b>{p.name}</b> · ✅ {p.approved}
                          {p.pending > 0 && ` · ⏳ ${p.pending}`}
                          {p.rejected > 0 && ` · ✕ ${p.rejected}`}
                          {p.done && " · взе точките"}
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              </div>
              <div className="flex gap-1">
                <button type="button" disabled={pending} onClick={() => edit(r)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-sea-600 hover:bg-sea-500/10">
                  {t.edit}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    confirm(t.confirmDel) &&
                    start(async () => {
                      await deleteChallengeAction(r.id);
                      if (editId === r.id) {
                        setEditId(null);
                        setF(empty);
                      }
                      router.refresh();
                    })
                  }
                  className="rounded-lg px-3 py-1.5 text-sm font-semibold text-scrapped hover:bg-scrapped/10"
                >
                  {t.del}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
