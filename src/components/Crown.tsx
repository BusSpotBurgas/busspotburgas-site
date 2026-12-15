import Link from "next/link";
import { CROWN_ICON, CROWN_POINTS, getMonthCrowns, type Crowns } from "@/lib/crowns";
import { createPublicClient } from "@/lib/supabase/server";
import { Avatar } from "./ProfileForm";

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

/** Почетна стълбичка на началната страница: топ 3 спотъри на миналия месец с подаръците им. */
export async function TopSpottersPodium({ lang }: { lang: string }) {
  const crowns = await getMonthCrowns();
  const ids = Object.keys(crowns.top);
  if (!ids.length) return null;
  const { data } = await createPublicClient().from("profiles").select("id,display_name,avatar_url").in("id", ids);
  const bg = lang !== "en";
  const list = (data ?? [])
    .map((p) => ({ id: p.id as string, name: (p.display_name as string | null) ?? "—", avatar: p.avatar_url as string | null, ...crowns.top[p.id as string] }))
    .sort((a, b) => a.place - b.place);
  const order = [list.find((x) => x.place === 2), list.find((x) => x.place === 1), list.find((x) => x.place === 3)].filter(Boolean) as typeof list;
  const h = { 1: "h-24", 2: "h-16", 3: "h-12" } as const;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <div className="rounded-card border border-amber-200 bg-gradient-to-b from-amber-50 to-surface p-5 shadow-card">
        <h2 className="text-center font-display text-xl font-bold">🏆 {bg ? `Топ спотъри на ${crowns.month}` : `Top spotters of ${crowns.monthEn}`}</h2>
        <p className="mt-1 text-center text-xs text-muted">
          {bg ? `Подаръци: 👑 корона, рамка на снимката и +${CROWN_POINTS[1]} / +${CROWN_POINTS[2]} / +${CROWN_POINTS[3]} точки` : `Gifts: crown, avatar frame and +${CROWN_POINTS[1]} / +${CROWN_POINTS[2]} / +${CROWN_POINTS[3]} points`}
        </p>
        <div className="mt-4 flex items-end justify-center gap-3">
          {order.map((x) => (
            <Link key={x.id} href={`/${lang}/spotter/${x.id}`} className="flex w-28 flex-col items-center text-center hover:opacity-90">
              <span className="text-2xl">{CROWN_ICON[x.place]}</span>
              <Avatar url={x.avatar} name={x.name} size={x.place === 1 ? "size-16" : "size-12"} frame={x.place} />
              <span className="mt-1 max-w-full truncate text-sm font-bold">{x.name}</span>
              <span className="text-xs text-muted">📸 {x.photos}</span>
              <span className={`mt-1 grid w-full place-items-center rounded-t-lg font-display text-lg font-extrabold text-white ${h[x.place]} ${x.place === 1 ? "bg-amber-400" : x.place === 2 ? "bg-slate-400" : "bg-orange-400"}`}>{x.place}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
