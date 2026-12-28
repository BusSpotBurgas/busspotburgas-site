"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SeenBadge } from "./Presence";
import { Avatar } from "./Avatar";
import { SpotterName } from "./Cosmetics";
import type { SpotterCard } from "@/lib/spotters";

type Sort = "points" | "photos" | "holders" | "name";
type T = {
  search: string; sort: string; byPoints: string; byPhotos: string; byHolders: string; byName: string; onlyHolders: string;
  points: string; photos: string; holders: string; noHolders: string; owner: string; partner: string; admin: string; none: string; count: string;
};

/** Списък на всички спотъри с титулярите им – търсене по име или номер на кола. */
export function SpotterDirectory({ spotters, models, ranks, lang, t }: { spotters: SpotterCard[]; models: Record<string, string>; ranks: Record<string, string>; lang: string; t: T }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("points");
  const [only, setOnly] = useState(false);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const filtered = spotters.filter(
      (p) => (!only || p.holders.length > 0) && (!s || p.name.toLowerCase().includes(s) || (p.city ?? "").toLowerCase().includes(s) || p.holders.some((h) => h.fleet.includes(s)))
    );
    const cmp: Record<Sort, (a: SpotterCard, b: SpotterCard) => number> = {
      points: (a, b) => b.points - a.points,
      photos: (a, b) => b.photos - a.photos,
      holders: (a, b) => b.holders.length - a.holders.length,
      name: () => 0,
    };
    // езикът е изрично: иначе сървърът и телефонът подреждат различно тези с равни точки (грешка #418)
    const byName = (a: SpotterCard, b: SpotterCard) => a.name.localeCompare(b.name, lang === "bg" ? "bg" : "en");
    return [...filtered].sort((a, b) => cmp[sort](a, b) || byName(a, b));
  }, [spotters, q, sort, only, lang]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.search}
          className="min-w-0 rounded-xl border border-line bg-surface px-3.5 py-2.5 outline-none focus:border-sea-400"
        />
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={t.sort} className="rounded-xl border border-line bg-surface px-3 py-2.5">
          <option value="points">{t.byPoints}</option>
          <option value="photos">{t.byPhotos}</option>
          <option value="holders">{t.byHolders}</option>
          <option value="name">{t.byName}</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <label className="inline-flex items-center gap-2">
          <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} className="size-4 accent-sea-500" />
          {t.onlyHolders}
        </label>
        <span className="text-muted">{t.count.replace("{n}", String(list.length))}</span>
      </div>

      {list.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">{t.none}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map((p) => (
            <li key={p.id} className="min-w-0 rounded-card border border-line bg-surface p-4 shadow-card">
              <div className="flex items-center gap-3">
                <Avatar url={p.avatar} name={p.name} size="size-12 text-lg" frame={p.crownPlace} uid={p.id} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link href={`/${lang}/spotter/${p.id}`} className="truncate font-display text-lg font-bold hover:underline">
                      <SpotterName uid={p.id} name={p.name} lang={lang} />
                    </Link>
                    {p.isAdmin && <span className="rounded-full bg-sea-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">{t.admin}</span>}
                    {p.crown && <span title={lang === "en" ? "Top spotter last month" : "Топ спотър миналия месец"}>{p.crown}</span>}
                    <SeenBadge iso={p.lastSeen} lang={lang} compact />
                  </div>
                  <p className="text-xs text-muted">
                    {p.city && <>📍 {p.city} · </>}
                    {ranks[p.rank]} · ⭐ {p.points} {t.points} · 📸 {p.photos} {t.photos}
                    {p.tiktok && (
                      <>
                        {" · "}
                        <a href={`https://www.tiktok.com/@${p.tiktok}`} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">
                          @{p.tiktok}
                        </a>
                      </>
                    )}
                  </p>
                </div>
              </div>
              <div className="mt-3 border-t border-line pt-2">
                <p className="mb-1.5 text-xs font-semibold text-muted">🚌 {t.holders}</p>
                {p.holders.length === 0 ? (
                  <p className="text-xs text-muted">{t.noHolders}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {p.holders.map((h) => (
                      <Link
                        key={h.fleet}
                        href={`/${lang}/bus/${h.fleet}`}
                        title={models[h.model] ?? h.model}
                        className={`rounded-lg border px-2 py-1 text-xs transition hover:border-sea-300 ${h.role === "owner" ? "border-sea-300 bg-sea-50" : "border-line bg-canvas"}`}
                      >
                        <span className="num font-bold">{h.fleet}</span> · {h.role === "owner" ? t.owner : t.partner}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
