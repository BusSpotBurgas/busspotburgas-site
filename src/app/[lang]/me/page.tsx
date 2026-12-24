import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { NewCardsBadge } from "@/components/NewCards";
import { HoldersList, ProfileHeader } from "@/components/ProfileCard";
import { BadgeList, RankProgress, StickerAlbum } from "@/components/Game";
import { Confetti } from "@/components/GameClient";
import { getFleet } from "@/lib/fleet";
import { getSpotterGame } from "@/lib/game";
import { createSessionClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { signOutAction } from "@/lib/auth-actions";
import { getHolderData } from "@/lib/holders";
import { CancelInvite, InviteAnswer, VoteOwner } from "@/components/Social";
import { fmt } from "@/lib/fmt";
import { ProfileShare } from "@/components/Extras";
import { BusSilhouette } from "@/components/BusSilhouette";
import { getHoldersActivity } from "@/lib/social";
import { ProfileBg } from "@/components/Cosmetics";
import { HowMuchLeft } from "@/components/HowMuchLeft";
import { Showcase } from "@/components/Showcase";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false } };

export default async function MePage({ params }: PageProps<"/[lang]/me">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-8" />}>
      <Me lang={lang} />
    </Suspense>
  );
}

async function Me({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/me`);
  if (user.profile.onboarding_step !== "done") redirect(`/${lang}/onboarding`);
  const db = await createSessionClient();
  const [t, data, activity, game, fleet, celebrate, favs, mine, loginStreak, earnedQ] = await Promise.all([
    getDictionary(lang),
    getHolderData(user.id),
    getHoldersActivity(user.id),
    getSpotterGame(user.id),
    getFleet(),
    db.from("notifications").select("id", { count: "exact" }).eq("user_id", user.id).in("type", ["badge", "rank"]).is("read_at", null).limit(1),
    db.from("favorites").select("created_at,vehicles(fleet_number)").eq("user_id", user.id).order("created_at", { ascending: false }),
    db.from("profiles").select("cover_url,pinned_photos").eq("id", user.id).maybeSingle(),
    db.rpc("login_streak", { p_user: user.id }),
    db.rpc("earned_titles", { p_user: user.id }),
  ]);
  const days = Number(loginStreak.data ?? 0);
  const favNumbers = ((favs.data ?? []) as unknown as { vehicles: { fleet_number: string } | null }[]).map((f) => f.vehicles?.fleet_number).filter(Boolean) as string[];
  const favList = favNumbers.map((n) => fleet.vehicles.find((v) => v.fleet_number === n)).filter((v) => v !== undefined);
  const hasActivity = activity.forMe.length + activity.mine.length + activity.elections.length > 0;
  const p = user.profile;
  const isAdmin = p.role === "admin";

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <ProfileBg uid={user.id} />
      {!user.emailConfirmed && (
        <p className="rounded-card border border-stop/30 bg-sand p-4 text-sm">{t.me.emailUnconfirmed}</p>
      )}
      <ProfileHeader
        name={p.display_name ?? "—"}
        avatar={p.avatar_url}
        tiktok={p.tiktok}
        isAdmin={isAdmin}
        rank={t.ranks[game.rank]}
        points={game.total}
        pointsLabel={t.me.points}
        stats={fmt(t.me.photoStats, { photos: game.photos, buses: game.collected.length }) + (game.streak > 0 ? ` · ${fmt(t.me.streak, { n: game.streak })}` : "")}
        bio={p.bio}
        cover={(mine.data?.cover_url as string | null) ?? null}
        uid={user.id}
        lang={lang}
      />

      <Suspense>
        <Showcase ids={((mine.data as { pinned_photos?: string[] } | null)?.pinned_photos ?? []) as string[]} lang={lang} former={t.photo.formerSpotter} mine />
      </Suspense>

      <HowMuchLeft
        lang={lang}
        total={game.total}
        ranks={t.ranks}
        earned={(earnedQ.data ?? []) as { id: string; progress: number; goal: number }[]}
        cards={{
          have: fleet.vehicles.filter((v) => game.collected.includes(v.fleet_number)).length,
          all: fleet.vehicles.filter((v) => ["run", "new", "stop", "service"].includes(v.status) || game.collected.includes(v.fleet_number)).length,
        }}
        days={days}
      />

      {days > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50 p-4">
          <span className="text-3xl" aria-hidden="true">🔥</span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-extrabold">
              {lang === "en" ? `${days} day${days === 1 ? "" : "s"} in a row` : `${days} ${days === 1 ? "ден" : "дни"} подред в сайта`}
            </p>
            <p className="text-xs text-muted">
              {lang === "en" ? "+1 point every day you visit · +10 bonus every 7 days in a row" : "+1 точка за всеки ден, в който влезеш · +10 бонус на всеки 7 поредни дни"}
            </p>
          </div>
          <div className="flex gap-1" aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className={`size-3 rounded-full ${i < days % 7 || (days % 7 === 0 && days > 0) ? "bg-orange-500" : "bg-orange-200"}`} />
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Link href={`/${lang}/settings`} className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:border-sea-300">
          ⚙ {t.me.settings}
        </Link>
        <Link href={`/${lang}/shop`} className="rounded-xl bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sea-600">
          🛍 {lang === "en" ? "Shop" : "Магазин"}
        </Link>
        <Link href={`/${lang}/me/cards`} className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:border-sea-300">
          🃏 {lang === "en" ? "My cards" : "Моите карти"}
          <NewCardsBadge uid={user.id} collected={game.collected} lang={lang} />
        </Link>
        <Link href={`/${lang}/messages`} className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:border-sea-300">
          💬 {t.threads.myTitle}
        </Link>
        <Link href={`/${lang}/me/photos`} className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:border-sea-300">
          📷 {t.myPhotos.title}
        </Link>
        <Link href={`/${lang}/spotter/${user.id}`} className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:border-sea-300">
          👁 {t.me.publicProfile}
        </Link>
        {(["saved", "albums", "collection", "watermark"] as const).map((k) => (
          <Link key={k} href={`/${lang}/me/${k}`} className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:border-sea-300">
            {t.collect.links[k]}
          </Link>
        ))}
        {isAdmin && (
          <Link href={`/${lang}/admin`} className="rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white">
            🛡 {t.nav.admin}
          </Link>
        )}
        <ProfileShare
          name={p.display_name ?? "spotter"}
          avatar={p.avatar_url}
          rank={t.ranks[game.rank]}
          points={game.total}
          collected={game.collected.length}
          total={fleet.vehicles.length}
          badges={game.badges.length}
          labels={t.extras.card}
        />
        <form action={signOutAction} className="ml-auto">
          <input type="hidden" name="lang" value={lang} />
          <button className="rounded-xl px-4 py-2.5 text-sm font-semibold text-muted hover:text-scrapped">{t.nav.signOut}</button>
        </form>
      </div>

      {hasActivity && (
        <section id="holders-activity" className="space-y-3 rounded-card border border-sea-200 bg-sea-50/60 p-5">
          <h2 className="font-display text-xl font-bold">🤝 {t.social.holdersActivity}</h2>
          {activity.forMe.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-semibold">{t.social.invitesForMe}</p>
              <ul className="space-y-2">
                {activity.forMe.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface p-3 text-sm">
                    <span>
                      <b>{i.profiles?.display_name}</b> → <Link href={`/${lang}/bus/${i.vehicles?.fleet_number}`} className="num font-bold text-sea-600">{i.vehicles?.fleet_number}</Link>
                      {i.message && <span className="block text-muted">„{i.message}“</span>}
                    </span>
                    <InviteAnswer id={i.id} t={t.social} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {activity.elections.map((e) => (
            <div key={e.id} className="rounded-xl bg-surface p-3 text-sm">
              <p className="mb-2"><b>🗳 {t.social.vote}</b> · <span className="num font-bold">{e.fleet}</span> · <span className="text-muted">{fmt(t.social.votesUntil, { date: new Date(e.ends_at).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB") })}</span></p>
              <VoteOwner election={e.id} candidates={e.candidates} myVote={e.myVote} t={t.social} />
            </div>
          ))}
          {activity.mine.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-semibold">{t.social.myRequests}</p>
              <ul className="space-y-1 text-sm">
                {activity.mine.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2">
                    <span><span className="num font-bold">{i.vehicles?.fleet_number}</span> · <span className="text-muted">{t.social.waiting}</span></span>
                    <CancelInvite id={i.id} t={t.social} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <Confetti fire={(celebrate.count ?? 0) > 0} />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_1.3fr]">
        <div className="rounded-card border border-line bg-surface p-5 shadow-card">
          <RankProgress total={game.total} rank={game.rank} t={t.game} ranks={t.ranks} />
        </div>
        <div className="rounded-card border border-line bg-surface p-5 shadow-card">
          <h2 className="mb-3 font-display text-lg font-bold">🎫 {t.game.badges}</h2>
          <BadgeList badges={game.badges} t={t.game} models={fleet.models} />
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl font-bold">{t.me.holders}</h2>
        <HoldersList
          models={data.models}
          numbers={data.vehicles.filter((v) => v.owner === "me")}
          noHolder={data.noHolder}
          emptyLabel={t.me.noHolders}
          noneLabel={t.me.noHolderModels}
        />
      </section>

      <section className="rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 className="mb-3 font-display text-lg font-bold">⭐ {t.extras.fav.title}</h2>
        {favList.length === 0 ? (
          <p className="text-sm text-muted">{t.extras.fav.empty}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {favList.map((v) => {
              const m = fleet.models.find((x) => x.id === v.model_id);
              return (
                <Link key={v.fleet_number} href={`/${lang}/bus/${v.fleet_number}`} className="min-w-0 rounded-xl border border-line bg-canvas p-3 transition hover:border-sea-300">
                  {m && <BusSilhouette kind={m.silhouette} color={m.color} className="w-16" />}
                  <p className="num mt-1 text-xl font-bold">{v.fleet_number}</p>
                  <p className="truncate text-xs text-muted">{m?.name}</p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 className="mb-3 font-display text-lg font-bold">📒 {t.game.album}</h2>
        <StickerAlbum models={fleet.models} numbers={fleet.vehicles} collected={game.collected} lang={lang} t={t.game} />
      </section>

    </div>
  );
}
