"use client";

import Link from "next/link";
import { useRef, useState, type PointerEvent } from "react";

export type Tier = "legendary" | "rare" | "common";
export type CardItem = { fleet: string; model: string; color: string; tier: Tier; cover: string | null; mine: boolean; photos: number };

export const TIER = {
  legendary: { bg: "Легендарна", en: "Legendary", icon: "💎", frame: "from-amber-300 via-yellow-200 to-amber-500", ring: "ring-amber-400", text: "text-amber-700", glow: "shadow-[0_0_18px_rgba(251,191,36,0.55)]" },
  rare: { bg: "Рядка", en: "Rare", icon: "🔮", frame: "from-violet-400 via-fuchsia-300 to-violet-600", ring: "ring-violet-400", text: "text-violet-700", glow: "shadow-[0_0_14px_rgba(167,139,250,0.5)]" },
  common: { bg: "Обикновена", en: "Common", icon: "🃏", frame: "from-slate-300 via-slate-100 to-slate-400", ring: "ring-slate-300", text: "text-slate-600", glow: "" },
} as const;

/** Накланя картата под пръста/мишката. Пише направо CSS променливи – без прерисуване на React. */
function useTilt() {
  const cur = useRef<{ el: HTMLElement; box: DOMRect } | null>(null);
  const reset = () => {
    const el = cur.current?.el;
    cur.current = null;
    if (!el) return;
    delete el.dataset.on;
    for (const v of ["--rx", "--ry"]) el.style.removeProperty(v);
  };
  const move = (e: PointerEvent) => {
    const el = (e.target as Element).closest<HTMLElement>("[data-tilt]");
    if (el !== cur.current?.el) {
      reset();
      if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      cur.current = { el, box: el.getBoundingClientRect() };
      el.dataset.on = "";
    }
    if (!cur.current) return;
    const { box } = cur.current;
    const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
    const s = cur.current.el.style;
    s.setProperty("--rx", `${((0.5 - y) * 22).toFixed(1)}deg`);
    s.setProperty("--ry", `${((x - 0.5) * 26).toFixed(1)}deg`);
    s.setProperty("--gx", `${Math.round(x * 100)}%`);
    s.setProperty("--gy", `${Math.round(y * 100)}%`);
  };
  return { onPointerDown: move, onPointerMove: move, onPointerLeave: reset, onPointerUp: reset, onPointerCancel: reset };
}

/** Тестето: всяка кола е карта; събраните са цветни, липсващите – тъмни със „?“ */
export function CardDeck({ cards, lang }: { cards: CardItem[]; lang: string }) {
  const bg = lang !== "en";
  const [filter, setFilter] = useState<"all" | "mine" | "missing">("all");
  const [tier, setTier] = useState<Tier | "any">("any");
  const tilt = useTilt();
  const list = cards.filter((c) => (filter === "all" || (filter === "mine" ? c.mine : !c.mine)) && (tier === "any" || c.tier === tier));
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm font-semibold transition ${on ? "border-sea-500 bg-sea-500 text-white" : "border-line bg-surface hover:border-sea-300"}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([
          ["all", bg ? "Всички" : "All"],
          ["mine", bg ? "Моите" : "Mine"],
          ["missing", bg ? "Липсващи" : "Missing"],
        ] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={chip(filter === k)}>
            {l}
          </button>
        ))}
        <span className="mx-1 w-px bg-line" />
        <button type="button" onClick={() => setTier("any")} className={chip(tier === "any")}>
          {bg ? "Всякаква рядкост" : "Any rarity"}
        </button>
        {(Object.keys(TIER) as Tier[]).map((k) => (
          <button key={k} type="button" onClick={() => setTier(k)} className={chip(tier === k)}>
            {TIER[k].icon} {bg ? TIER[k].bg : TIER[k].en}
          </button>
        ))}
      </div>
      <ul {...tilt} className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {list.map((c) => {
          const T = TIER[c.tier];
          return (
            <li key={c.fleet}>
              <Link
                data-tilt={c.mine ? "" : undefined}
                draggable={false}
                href={c.mine ? `/${lang}/bus/${c.fleet}` : `/${lang}/upload?bus=${c.fleet}`}
                className={`group block rounded-2xl bg-gradient-to-br p-[3px] ${c.mine ? `tilt ${T.frame} ${T.glow}` : "from-slate-700 to-slate-900"}`}
              >
                <div className={`relative flex h-full flex-col overflow-hidden rounded-[0.9rem] ${c.mine ? "bg-surface" : "bg-slate-800 text-white"}`}>
                  <div className="flex items-center justify-between px-2.5 pt-2 text-[11px] font-bold">
                    <span className={c.mine ? T.text : "text-white/60"}>
                      {T.icon} {bg ? T.bg : T.en}
                    </span>
                    <span className="size-2.5 rounded-full" style={{ background: c.color }} />
                  </div>
                  <div className="relative mx-2.5 mt-1.5 aspect-[4/3] overflow-hidden rounded-lg bg-canvas">
                    {c.mine && c.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.cover} alt="" loading="lazy" draggable={false} className="size-full object-cover" />
                    ) : (
                      <div className={`grid size-full place-items-center text-4xl font-black ${c.mine ? "text-sea-300" : "bg-slate-700 text-white/30"}`}>?</div>
                    )}
                    {c.mine && c.tier !== "common" && <span className="tilt-shine" aria-hidden="true" />}
                  </div>
                  <div className="px-2.5 pb-2.5 pt-2">
                    <p className="num font-display text-2xl font-extrabold leading-none">{c.fleet}</p>
                    <p className={`mt-0.5 truncate text-[11px] ${c.mine ? "text-muted" : "text-white/50"}`}>{c.model}</p>
                    {!c.mine && <p className="mt-1 text-[11px] font-semibold text-amber-300">📸 {bg ? "Снимай, за да я вземеш" : "Photograph it to get it"}</p>}
                  </div>
                  {c.mine && <span className="tilt-glare" aria-hidden="true" />}
                  {c.mine && c.tier !== "common" && <span className={`tilt-holo ${c.tier === "legendary" ? "tilt-rainbow" : ""}`} aria-hidden="true" />}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">{bg ? "Няма карти тук." : "No cards here."}</p>}
    </div>
  );
}
