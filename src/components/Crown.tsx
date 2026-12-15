import { CROWN_ICON, type Crowns } from "@/lib/crowns";

/** „👑 Топ спотър на ноември · 1-во място“ – подарък за най-активните миналия месец. */
export function CrownBadge({ id, crowns, lang, compact = false }: { id: string; crowns: Crowns; lang: string; compact?: boolean }) {
  const c = crowns.top[id];
  if (!c) return null;
  const bg = lang !== "en";
  const label = bg
    ? `Топ спотър на ${crowns.month} · ${c.place}-во място (${c.photos} снимки)`
    : `Top spotter of ${crowns.monthEn} · #${c.place} (${c.photos} photos)`;
  if (compact) return <span title={label} aria-label={label}>{CROWN_ICON[c.place]}</span>;
  const tone = c.place === 1 ? "bg-amber-100 text-amber-800 border-amber-300" : c.place === 2 ? "bg-slate-100 text-slate-700 border-slate-300" : "bg-orange-50 text-orange-800 border-orange-200";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${tone}`}>
      {CROWN_ICON[c.place]} {label}
    </span>
  );
}
