"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { mergeAdsAction } from "@/lib/ad-actions";

export type AdRow = { ad: string; n: number };

/** „Бургас Инвест“, „бургас инвест“, „Бургас-Инвест“ → един ключ */
const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/[„“"'«»`’]/g, "")
    .replace(/[-_.,/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function AdMerger({ ads }: { ads: AdRow[] }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  const [msg, setMsg] = useState<string>();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [target, setTarget] = useState("");

  // Автоматично открити групи (поне 2 различни изписвания)
  const groups = useMemo(() => {
    const m = new Map<string, AdRow[]>();
    for (const a of ads) m.set(key(a.ad), [...(m.get(key(a.ad)) ?? []), a]);
    return [...m.values()].filter((g) => g.length > 1).map((g) => [...g].sort((a, b) => b.n - a.n));
  }, [ads]);

  const merge = (from: string[], to: string) =>
    run(async () => {
      const r = await mergeAdsAction(from, to);
      if ("error" in r) return setMsg("Нещо се обърка.");
      setMsg(`Готово ✔ Сменени ${r.changed} снимки → „${to}“`);
      setPicked([]);
      setTarget("");
      router.refresh();
    });

  const shown = ads.filter((a) => !q || key(a.ad).includes(key(q)));

  return (
    <div className="space-y-6">
      {msg && <p className="rounded-card border border-run/40 bg-run/5 p-3 text-sm font-semibold text-run">{msg}</p>}

      <section className="space-y-3 rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 className="font-display text-lg font-bold">⚡ Открити двойници ({groups.length})</h2>
        <p className="text-sm text-muted">Сайтът сам намира реклами, които се различават само по главни букви, тире или кавички. Избери правилното изписване и натисни „Обедини“.</p>
        {groups.length === 0 ? (
          <p className="text-sm text-run">✅ Няма двойници – всички реклами са изписани еднакво.</p>
        ) : (
          <ul className="space-y-3">
            {groups.map((g) => (
              <Group key={g[0].ad} g={g} pending={pending} onMerge={merge} />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 className="font-display text-lg font-bold">✋ Обедини на ръка</h2>
        <p className="text-sm text-muted">За случаи, които сайтът не познава сам (напр. „Билла“ и „Billa“). Отметни рекламите, напиши как да се казват и натисни „Обедини“.</p>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Търси реклама…" className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm" />
        <ul className="max-h-80 space-y-1 overflow-y-auto rounded-xl border border-line p-2">
          {shown.map((a) => (
            <li key={a.ad}>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-canvas">
                <input
                  type="checkbox"
                  checked={picked.includes(a.ad)}
                  onChange={(e) => {
                    setPicked(e.target.checked ? [...picked, a.ad] : picked.filter((x) => x !== a.ad));
                    if (e.target.checked && !target) setTarget(a.ad);
                  }}
                  className="accent-sea-500"
                />
                <span className="flex-1">{a.ad}</span>
                <span className="text-xs text-muted">{a.n} снимки</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <input value={target} onChange={(e) => setTarget(e.target.value)} maxLength={80} placeholder="Правилното име" className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 py-2 text-sm" />
          <button
            type="button"
            disabled={pending || picked.length === 0 || !target.trim()}
            onClick={() => confirm(`Да сменя ${picked.length} реклами на „${target.trim()}“ във всички снимки?`) && merge(picked, target.trim())}
            className="rounded-xl bg-sea-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
          >
            Обедини избраните ({picked.length})
          </button>
        </div>
      </section>
    </div>
  );
}

function Group({ g, pending, onMerge }: { g: AdRow[]; pending: boolean; onMerge: (from: string[], to: string) => void }) {
  const [to, setTo] = useState(g[0].ad);
  const total = g.reduce((s, a) => s + a.n, 0);
  return (
    <li className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
      <div className="flex flex-wrap gap-2">
        {g.map((a) => (
          <label key={a.ad} className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${to === a.ad ? "border-sea-500 bg-sea-50 font-bold" : "border-line bg-surface"}`}>
            <input type="radio" checked={to === a.ad} onChange={() => setTo(a.ad)} className="accent-sea-500" />
            {a.ad} <span className="text-xs font-normal text-muted">· {a.n}</span>
          </label>
        ))}
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() => onMerge(g.map((a) => a.ad), to)}
        className="mt-2 rounded-lg bg-sea-500 px-3 py-1.5 text-sm font-bold text-white hover:bg-sea-600 disabled:opacity-40"
      >
        Обедини в „{to}“ ({total} снимки)
      </button>
    </li>
  );
}
