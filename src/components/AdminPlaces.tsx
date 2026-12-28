"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { PlaceGroup } from "@/lib/photo-map";
import { mergePlacesAction, undoPlacesAction, type PlaceUndo } from "@/lib/place-actions";

type Row = { place: string; n: number };
const photos = (n: number) => (n === 1 ? "1 снимка" : `${n} снимки`);
const field = "w-full rounded-xl border border-line bg-surface px-3 py-2 text-[15px] outline-none focus:border-sea-400";

export function PlaceMerger({ groups, rows, names }: { groups: PlaceGroup[]; rows: Row[]; names: string[] }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string; undo?: PlaceUndo }>();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [target, setTarget] = useState("");

  const merge = (from: string[], to: string) =>
    run(async () => {
      const r = await mergePlacesAction(from, to).catch(() => ({ error: "generic" }));
      if ("error" in r) return setMsg({ ok: false, text: "Нещо се обърка. Презареди страницата и виж какво е сменено." });
      setMsg({ ok: true, text: `Готово: ${photos(r.changed)} → „${to}“`, undo: r.undo });
      setPicked([]);
      setTarget("");
      router.refresh();
    });
  const undo = (u: PlaceUndo) =>
    run(async () => {
      const r = await undoPlacesAction(u).catch(() => ({ error: "generic" }));
      if ("error" in r) return setMsg({ ok: false, text: "Не успях да върна всичко. Презареди страницата." });
      setMsg({ ok: true, text: `Върнато: ${photos(r.changed)} са със старото място` });
      router.refresh();
    });
  const shown = rows.filter((r) => !q.trim() || r.place.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="space-y-6">
      <div aria-live="polite">
        {msg && (
          <p className={`flex flex-wrap items-center justify-between gap-2 rounded-card border p-3 text-sm font-semibold ${msg.ok ? "border-run/40 bg-run/5 text-run" : "border-scrapped/30 bg-scrapped/5 text-scrapped"}`}>
            {msg.text}
            {msg.undo && (
              <button type="button" disabled={pending} onClick={() => undo(msg.undo!)} className="rounded-lg border border-line bg-surface px-3 py-1.5 text-ink disabled:opacity-40">
                ↩ Върни
              </button>
            )}
          </p>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold">Предложения ({groups.length})</h2>
        <p className="text-sm text-muted">Отметнатите са същото място, само че написано различно. Неотметнатите са близо до него: отметни ги само ако си сигурен/на.</p>
        {groups.length === 0 ? <p className="text-sm text-run">✅ Всички места са написани еднакво.</p> : <ul className="space-y-3">{groups.map((g) => <Group key={g.to} g={g} pending={pending} onMerge={merge} />)}</ul>}
      </section>

      <section className="space-y-3 rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 className="font-display text-lg font-bold">Обедини на ръка</h2>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Търси място…" aria-label="Търси място" className={field} />
        <ul className="max-h-80 space-y-1 overflow-y-auto overscroll-contain rounded-xl border border-line p-2">
          {shown.map((r) => (
            <li key={r.place}>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-canvas">
                <input type="checkbox" checked={picked.includes(r.place)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.place] : picked.filter((x) => x !== r.place))} className="size-4.5 accent-sea-500" />
                <span className="min-w-0 flex-1 break-words">{r.place}</span>
                <span className="shrink-0 text-xs text-muted">{photos(r.n)}</span>
              </label>
            </li>
          ))}
        </ul>
        <input value={target} onChange={(e) => setTarget(e.target.value)} maxLength={80} list="all-places" placeholder="Правилното име" aria-label="Правилното име" className={field} />
        <datalist id="all-places">{names.map((n) => <option key={n} value={n} />)}</datalist>
        <button
          type="button"
          disabled={pending || !picked.length || target.trim().length < 2}
          onClick={() => confirm(`Да сменя ${picked.length === 1 ? "1 място" : `${picked.length} места`} на „${target.trim()}“ във всички снимки?`) && merge(picked, target.trim())}
          className="w-full rounded-xl bg-sea-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"
        >
          Обедини избраните ({picked.length})
        </button>
      </section>
    </div>
  );
}

function Group({ g, pending, onMerge }: { g: PlaceGroup; pending: boolean; onMerge: (from: string[], to: string) => void }) {
  const [on, setOn] = useState(g.items.filter((i) => i.sure).map((i) => i.place));
  const n = g.items.filter((i) => on.includes(i.place)).reduce((s, i) => s + i.n, 0);
  return (
    <li className="space-y-2 rounded-card border border-line bg-surface p-4 shadow-card">
      <p className="font-semibold">
        {g.to} <span className="text-xs font-normal text-muted">{g.right ? `вече така: ${photos(g.right)}` : "още няма снимка с това име"}</span>
      </p>
      <ul>
        {g.items.map((i) => (
          <li key={i.place}>
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5 text-sm">
              <input type="checkbox" checked={on.includes(i.place)} onChange={(e) => setOn(e.target.checked ? [...on, i.place] : on.filter((x) => x !== i.place))} className="size-4.5 accent-sea-500" />
              <span className="min-w-0 flex-1 break-words">{i.place}</span>
              <span className="shrink-0 text-xs text-muted">{photos(i.n)}</span>
            </label>
          </li>
        ))}
      </ul>
      <button type="button" disabled={pending || !n} onClick={() => onMerge(on, g.to)} className="rounded-lg bg-sea-500 px-3 py-2 text-sm font-bold text-white hover:bg-sea-600 disabled:opacity-40">
        Обедини ({photos(n)})
      </button>
    </li>
  );
}
