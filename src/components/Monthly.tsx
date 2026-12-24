import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { fmt } from "@/lib/fmt";
import { getLeaderboard, getMonthly, getMyPotmVote } from "@/lib/game";
import type { Dictionary } from "@/lib/i18n";
import { publicPhotoUrl } from "@/lib/photo-shared";
import { getPhoto } from "@/lib/photos";
import { BusSilhouette } from "./BusSilhouette";
import { PotmVoteButton } from "./GameClient";
import { Avatar } from "./Avatar";

/**
 * Картата вдясно в началото на сайта: снимката на месеца; докато още няма избрана –
 * водещата в момента за този месец (по гласове, после по харесвания). Без снимки – нарисуван автобус.
 */
export async function HeroMonthCard({ lang, t }: { lang: string; t: Dictionary }) {
  const m = await getMonthly();
  const leader = [...m.candidates].sort((a, b) => b.votes - a.votes || b.likes - a.likes)[0];
  const id = m.award?.photo_id ?? leader?.photo_id ?? null;
  const data = id ? await getPhoto(id) : null;
  if (!id || !data) {
    return (
      <div className="grid size-full place-items-center">
        <div className="animate-drive">
          <BusSilhouette kind="18m" color="#0B6FA4" className="w-[340px]" />
        </div>
      </div>
    );
  }
  const p = data.photo;
  const winner = Boolean(m.award?.photo_id);
  const month = new Date(winner ? m.award!.month : (m.window?.month ?? new Date().toISOString())).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", { month: "long", year: "numeric", timeZone: "Europe/Sofia" });
  return (
    <Link href={`/${lang}/photo/${p.id}`} className="group relative block size-full">
      <picture className="contents">
        <source media="(max-width: 640px)" srcSet={publicPhotoUrl(p.id, "thumb")} />
        { }
        <img src={publicPhotoUrl(p.id, "display")} fetchPriority="high" alt={`№ ${p.vehicles?.fleet_number ?? ""}`} className="size-full object-cover transition duration-500 group-hover:scale-[1.03]" />
      </picture>
      <span className="num absolute right-4 top-4 rounded-lg bg-white/90 px-3 py-1 text-2xl font-bold text-sea-600 shadow">{p.vehicles?.fleet_number}</span>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-5 pb-4 pt-14 text-white">
        <p className="text-xs font-semibold uppercase tracking-widest text-sea-200">
          🏆 {winner ? t.game.potmTitle : t.game.potmLeading} · {month}
        </p>
        <p className="font-display text-xl font-extrabold">{fmt(t.game.potmBy, { author: p.author_name ?? t.photo.formerSpotter })}</p>
      </div>
    </Link>
  );
}

/** Най-горе на началната: снимката на месеца (цял месец), с автор и „Създай профил“. */
export async function PhotoOfMonthHero({ lang, t }: { lang: string; t: Dictionary }) {
  const m = await getMonthly();
  if (!m.award?.photo_id) return null;
  const month = new Date(m.award.month).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", { month: "long", year: "numeric" });
  return (
    <section className="relative overflow-hidden bg-night">
      <Link href={`/${lang}/photo/${m.award.photo_id}`} className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={publicPhotoUrl(m.award.photo_id, "display")} alt="" className="mx-auto max-h-[70dvh] w-full object-cover opacity-90" />
      </Link>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-3 px-4 pb-5 pt-16 text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-sea-200">🏆 {t.game.potmTitle} · {month}</p>
            <p className="font-display text-2xl font-extrabold">{fmt(t.game.potmBy, { author: m.authorName ?? "" })}</p>
          </div>
          <Link href={`/${lang}/register`} className="rounded-xl bg-white px-4 py-2.5 font-semibold text-[#0F1B26] hover:bg-[#EEF7FC]">
            {t.game.createProfile}
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Гласуване (последните 3 дни) + спотър на месеца + топ спотъри. */
export async function MonthlyBlock({ lang, t }: { lang: string; t: Dictionary }) {
  const [m, top, user] = await Promise.all([getMonthly(), getLeaderboard("month", undefined, 5), getCurrentUser()]);
  const voting = m.window?.voting && m.candidates.length > 0;
  const myVote = voting && user && m.window ? await getMyPotmVote(user.id, m.window.month) : null;

  return (
    <section className="mx-auto grid max-w-6xl gap-4 px-4 pt-8 lg:grid-cols-[2fr_1fr]">
      <div className="rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 className="font-display text-xl font-bold">🗳 {t.game.potmVote}</h2>
        <p className="mt-1 text-sm text-muted">{voting ? t.game.potmVoteLead : t.game.potmSoon}</p>
        {voting && (
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {m.candidates.map((c) => (
              <li key={c.photo_id} className="overflow-hidden rounded-xl border border-line">
                <Link href={`/${lang}/photo/${c.photo_id}`} className="block aspect-video bg-canvas">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={publicPhotoUrl(c.photo_id, "thumb")} alt="" className="size-full object-cover" loading="lazy" />
                </Link>
                <div className="flex items-center justify-between gap-2 p-2 text-xs">
                  <span className="truncate">
                    <b className="num">{c.fleet_number}</b> · {c.author_name} · ♥ {c.likes}
                  </span>
                  {user ? (
                    <PotmVoteButton photoId={c.photo_id} voted={myVote === c.photo_id} own={c.user_id === user.id} t={t.game} />
                  ) : (
                    <Link href={`/${lang}/login`} className="text-sea-600">{t.game.potmLogin}</Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-4">
        {m.spotter && (
          <Link href={`/${lang}/spotter/${m.spotter.id}`} className="flex items-center gap-3 rounded-card border-2 border-dashed border-sea-300 bg-sea-50 p-4 hover:bg-sea-100">
            <Avatar url={m.spotter.avatar_url} name={m.spotter.display_name} size="size-14 text-xl" />
            <span>
              <span className="block text-xs font-semibold uppercase tracking-wider text-sea-600">⭐ {t.game.sotmTitle}</span>
              <span className="font-display text-lg font-bold">{m.spotter.display_name}</span>
            </span>
          </Link>
        )}
        <div className="rounded-card border border-line bg-surface p-4 shadow-card">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">{t.game.topSpotters}</h2>
            <Link href={`/${lang}/rankings`} className="text-xs font-semibold text-sea-600">{t.game.rankingsTitle} →</Link>
          </div>
          {top.length === 0 ? (
            <p className="text-sm text-muted">{t.game.empty}</p>
          ) : (
            <ol className="space-y-1.5">
              {top.map((r, i) => (
                <li key={r.user_id}>
                  <Link href={`/${lang}/spotter/${r.user_id}`} className="flex items-center gap-2 rounded-lg p-1 hover:bg-canvas">
                    <span className="w-5 text-center">{["🥇", "🥈", "🥉"][i] ?? i + 1}</span>
                    <Avatar url={r.avatar_url} name={r.display_name} size="size-7 text-xs" />
                    <span className="flex-1 truncate text-sm font-semibold">{r.display_name}</span>
                    <span className="num text-sm font-bold">{r.score}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
