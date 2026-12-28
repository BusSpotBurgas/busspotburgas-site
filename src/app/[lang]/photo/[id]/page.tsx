import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, Suspense, ViewTransition } from "react";
import { AdminPhotoEditor } from "@/components/AdminPhotoEditor";
import { AdminDeletePhoto } from "@/components/AdminDeletePhoto";
import { BonusEditor } from "@/components/BonusEditor";
import { ClaimButton, DownloadOriginal, SwipeNav } from "@/components/PhotoClient";
import { PhotoWait } from "@/components/PhotoWait";
import { MateAnswer, MateEditor } from "@/components/Mates";
import { MembersOnly } from "@/components/MembersOnly";
import { ShareStory } from "@/components/ShareStory";
import { LikeButton } from "@/components/LikeButton";
import { PhotoSeen } from "@/components/PhotoSeen";
import { PhotoZoom } from "@/components/PhotoZoom";
import { Comments, FollowButton } from "@/components/Social";
import { AlbumPicker, CoverButton, SaveButton } from "@/components/Collect";
import { getViewerCollect } from "@/lib/collect";
import { getPhotoSocial, getViewerPhoto } from "@/lib/social";
import { getCurrentUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Dictionary, type Locale } from "@/lib/i18n";
import type { AdminPhotoEdit } from "@/lib/photo-actions";
import { BONUSES, publicPhotoUrl, type BonusKey } from "@/lib/photo-shared";
import { SpotterName } from "@/components/Cosmetics";
import { PinButton, WeekVoteButton } from "@/components/Week";
import { inWeek, weekStart } from "@/lib/week";
import { createSessionClient } from "@/lib/supabase/server";
import { getAds, getPhoto } from "@/lib/photos";
import { getMateOptions, getMateStates, getPhotoMates } from "@/lib/mates";

export async function generateMetadata({ params }: PageProps<"/[lang]/photo/[id]">): Promise<Metadata> {
  const { id } = await params;
  const data = await getPhoto(id);
  if (!data) return {};
  const n = data.photo.vehicles?.fleet_number ?? "";
  return { title: `№ ${n} · ${data.photo.author_name ?? ""}`, openGraph: { images: [publicPhotoUrl(id, "display")] } };
}

export default async function PhotoPage({ params }: PageProps<"/[lang]/photo/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto aspect-video max-w-6xl bg-night" />}>
      <Suspense fallback={<PhotoWait />}>
        <Photo params={params} />
      </Suspense>
    </Suspense>
  );
}

async function Photo({ params }: { params: PageProps<"/[lang]/photo/[id]">["params"] }) {
  const { lang, id } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, data, mates] = await Promise.all([getDictionary(lang as Locale), getPhoto(id), getPhotoMates(id)]);
  if (!data) notFound();
  const { photo: p, prev, next } = data;
  const num = p.vehicles?.fleet_number ?? "";
  const href = (x: string | null) => (x ? `/${lang}/photo/${x}` : null);

  return (
    <div className="bg-night">
      <PhotoSeen id={p.id} />
      <SwipeNav prev={href(prev)} next={href(next)}>
        <div className="relative mx-auto max-w-6xl">
          <PhotoZoom src={publicPhotoUrl(p.id, "display")} alt={`№ ${num}`} lang={lang}>
          <ViewTransition name={`photo-${p.id}`} share="shot" default="none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={publicPhotoUrl(p.id, "display")}
            alt={`№ ${num}`}
            width={p.width ?? undefined}
            height={p.height ?? undefined}
            className="mx-auto max-h-[78dvh] w-auto object-contain"
            style={{ background: `url(${publicPhotoUrl(p.id, "thumb")}) center / cover` }}
          />
          </ViewTransition>
          </PhotoZoom>
          {prev && (
            <Link href={href(prev)!} aria-label={t.photo.prev} className="absolute left-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-2xl text-white hover:bg-black/60">
              ‹
            </Link>
          )}
          {next && (
            <Link href={href(next)!} aria-label={t.photo.next} className="absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/40 text-2xl text-white hover:bg-black/60">
              ›
            </Link>
          )}
        </div>
      </SwipeNav>

      <div className="bg-page">
        <div className="mx-auto max-w-3xl space-y-5 px-5 py-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1>
                <Link href={`/${lang}/bus/${num}`} className="num text-[clamp(2.2rem,10vw,3.6rem)] leading-none hover:text-sea-600">
                  {num}
                </Link>
              </h1>
              <p className="mt-2 text-muted">
                {t.kinds[p.kind]} ·{" "}
                {p.user_id ? (
                  <Link href={`/${lang}/spotter/${p.user_id}`} className="font-semibold text-ink hover:underline">
                    <SpotterName uid={p.user_id} name={p.author_name} lang={lang} />
                  </Link>
                ) : (
                  t.photo.formerSpotter
                )}
                {mates.map((m, i) => (
                  <Fragment key={m.id}>
                    {i === 0 ? (lang === "bg" ? " заедно с " : " with ") : i === mates.length - 1 ? (lang === "bg" ? " и " : " and ") : ", "}
                    <Link href={`/${lang}/spotter/${m.id}`} className="font-semibold text-ink hover:underline">
                      <SpotterName uid={m.id} name={m.name} lang={lang} />
                    </Link>
                  </Fragment>
                ))}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <ShareStory
                src={publicPhotoUrl(p.id, "display")}
                number={num}
                line={p.line}
                author={p.author_name ?? t.photo.formerSpotter}
                labels={{ share: t.photo.share, making: t.photo.making, failed: t.photo.failed }}
              />
              <Link href={`/${lang}/bus/${num}`} className="text-sm font-semibold text-sea-600 hover:underline">
                ← {t.photo.back}
              </Link>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-line py-4 text-[15px] sm:grid-cols-4">
            <div><dt className="text-muted">{t.photo.line}</dt><dd className="font-semibold">{p.line}{p.detour && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-800" title={p.detour_note ?? ""}>🚧 {lang === "en" ? "changed route" : "променен маршрут"}{p.detour_note ? `: ${p.detour_note}` : ""}</span>}</dd></div>
            <div><dt className="text-muted">{t.photo.place}</dt><dd className="font-semibold">{p.place}</dd></div>
            <div><dt className="text-muted">{t.photo.ad}</dt><dd className="font-semibold">{p.ad ?? (p.no_ad ? `🚫 ${t.upload.noAd}` : "—")}</dd></div>
            <div>
              <dt className="text-muted">{p.shot_on ? t.photo.shotOn : t.photo.date}</dt>
              <dd className="font-semibold">
                {(p.shot_on ? new Date(`${p.shot_on}T12:00:00Z`) : new Date(p.created_at)).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia" })}
              </dd>
            </div>
          </dl>
          {p.reviewer?.display_name && (
            <p className="px-1 text-sm text-muted">
              ✔ {t.photo.approvedBy} <span className="font-semibold text-ink">{p.reviewer.display_name}</span>
            </p>
          )}
          {p.also_fleet?.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-4 text-sm shadow-card">
              <span className="text-muted">{t.photo.also}:</span>
              {p.also_fleet.map((n) => (
                <Link key={n} href={`/${lang}/bus/${n}`} className="num rounded-md bg-sea-500 px-2 py-0.5 font-bold text-white hover:bg-sea-600">
                  {n}
                </Link>
              ))}
            </p>
          )}
          {p.bonuses?.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-4 text-sm shadow-card">
              <span className="text-muted">⭐ {t.bonusUi.onPhoto}:</span>
              {p.bonuses.filter((k): k is BonusKey => k in BONUSES).map((k) => (
                <span key={k} className="rounded-full bg-sand px-2.5 py-0.5 font-semibold">
                  {BONUSES[k].icon} {t.bonuses[k]} <span className="num text-run">+{BONUSES[k].pts}</span>
                </span>
              ))}
            </p>
          )}
          {/* Текстовете на потребителите – само като обикновен текст */}
          {p.description && <p className="whitespace-pre-line rounded-card border border-line bg-surface p-4 text-sm shadow-card">{p.description}</p>}

          <Suspense fallback={<div className="h-10" />}>
            <MembersOnly lang={lang} t={t} show="card" next={`/${lang}/photo/${p.id}`}>
              <Viewer
                photoId={p.id}
                authorId={p.user_id}
                authorName={p.author_name ?? t.photo.formerSpotter}
                t={t}
                lang={lang}
                bonuses={p.bonuses ?? []}
                edit={{ fleet: num, line: p.line, kind: p.kind, place: p.place, ad: p.ad ?? "", noAd: !p.ad && Boolean(p.no_ad), description: p.description ?? "", shotOn: p.shot_on ?? "", also: (p.also_fleet ?? []).join(", "), lat: p.lat, lon: p.lon }}
              />
            </MembersOnly>
          </Suspense>
        </div>
      </div>
    </div>
  );
}

/** Харесване, коментари и бутони според това кой гледа. */
async function Viewer({ photoId, authorId, authorName, t, lang, edit, bonuses }: { photoId: string; authorId: string | null; authorName: string; t: Dictionary; lang: string; edit: AdminPhotoEdit; bonuses: string[] }) {
  const [user, social] = await Promise.all([getCurrentUser(), getPhotoSocial(photoId)]);
  const view = user ? await getViewerPhoto(user.id, photoId) : { reaction: null, pending: [], followsAuthor: false };
  const isAuthor = Boolean(user && user.id === authorId);
  const col = user ? await getViewerCollect(user.id, photoId, isAuthor).catch(() => null) : null;
  // 📌 витрина и 🏅 снимка на седмицата
  const wk = weekStart();
  const sdb = await createSessionClient();
  const [ph, pins, wvotes, mates, spotters, seen] = await Promise.all([
    sdb.from("photos").select("status,reviewed_at,created_at").eq("id", photoId).maybeSingle(),
    user && isAuthor ? sdb.from("profiles").select("pinned_photos").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    sdb.from("potw_votes").select("user_id,photo_id").eq("week", wk).eq("photo_id", photoId),
    user ? getMateStates(photoId) : null,
    isAuthor ? getMateOptions() : [],
    isAuthor ? sdb.rpc("my_photo_views", { p_photo: photoId }) : null,
  ]);
  const views = seen && !seen.error ? (seen.data as Record<string, number>)[photoId] : undefined;
  const approved = ph.data?.status === "approved";
  const candidate = approved && inWeek(((ph.data?.reviewed_at as string | null) ?? (ph.data?.created_at as string)) || "", wk);
  const pinned = ((pins.data as { pinned_photos?: string[] } | null)?.pinned_photos ?? []).includes(photoId);
  const weekVotes = (wvotes.data ?? []) as { user_id: string }[];
  const me = isAuthor ? undefined : mates?.find((m) => m.id === user?.id);
  return (
    <div className="space-y-6">
      {me && approved && <MateAnswer key={me.status} photoId={photoId} author={authorName} status={me.status} lang={lang} />}
      {user?.profile.role === "admin" && (
        <details className="rounded-card border border-line bg-surface p-4 shadow-card">
          <summary className="cursor-pointer text-sm font-semibold">✎ {t.queue.editPublished}</summary>
          <div className="mt-3">
            <AdminPhotoEditor id={photoId} initial={edit} t={t} ads={await getAds()} />
          </div>
        </details>
      )}
      {user?.profile.role === "admin" && (
        <details className="rounded-card border border-line bg-surface p-4 shadow-card">
          <summary className="cursor-pointer text-sm font-semibold">⭐ {t.bonusUi.title} (admin)</summary>
          <div className="mt-3">
            <BonusEditor id={photoId} initial={bonuses} t={t} error={t.errors.generic} />
          </div>
        </details>
      )}
      {user?.profile.role === "admin" && (
        <details className="rounded-card border border-scrapped/40 bg-surface p-4 shadow-card">
          <summary className="cursor-pointer text-sm font-semibold text-scrapped">🗑 Изтрий снимката (admin)</summary>
          <div className="mt-3">
            <AdminDeletePhoto id={photoId} back={edit.fleet ? `/${lang}/bus/${edit.fleet}` : `/${lang}`} reasons={t.reasons} error={t.errors.generic} />
          </div>
        </details>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <LikeButton photoId={photoId} mine={view.reaction} counts={social.reactions} t={t.social} canLike={Boolean(user?.perms.includes("comment"))} lang={lang} />
        {user && authorId && !isAuthor && <FollowButton type="spotter" id={authorId} following={view.followsAuthor} t={t.social} />}
        {col?.ready && <SaveButton photoId={photoId} saved={col.saved} t={t.collect} />}
        {isAuthor && col?.ready && <CoverButton photoId={photoId} isCover={col.isCover} t={t.collect} />}
        {isAuthor && <DownloadOriginal id={photoId} label={t.photo.download} />}
        {isAuthor && approved && !(pins as { error?: unknown }).error && <PinButton photoId={photoId} pinned={pinned} lang={lang} />}
        {user && !isAuthor && candidate && !wvotes.error && <WeekVoteButton key={`${weekVotes.some((v) => v.user_id === user.id)}-${weekVotes.length}`} photoId={photoId} voted={weekVotes.some((v) => v.user_id === user.id)} votes={weekVotes.length} lang={lang} />}
        {user && !isAuthor && <ClaimButton id={photoId} t={t.photo} />}
      </div>
      {/* 👁 вижда го само авторът */}
      {views !== undefined && (
        <p className="rounded-card border border-line bg-surface px-4 py-3 text-sm shadow-card">
          <span className="font-semibold">👁 {views} {lang === "en" ? (views === 1 ? "person opened this photo" : "people opened this photo") : views === 1 ? "човек е отворил снимката" : "души са отворили снимката"}</span>
          <span className="block text-muted">{lang === "en" ? "Counted since the end of December 2026. Only you see this." : "Броим от края на декември 2026. Виждаш го само ти."}</span>
        </p>
      )}
      {isAuthor && approved && mates && <MateEditor photoId={photoId} mates={mates} options={spotters.filter((x) => x.id !== user?.id)} lang={lang} />}
      {isAuthor && col?.ready && <AlbumPicker photoId={photoId} albums={col.albums} t={t.collect} />}
      <div className="rounded-card border border-line bg-surface p-5 shadow-card">
        <Comments photoId={photoId} comments={social.comments} pending={view.pending} uid={user?.id ?? null} lang={lang} t={t.social} />
      </div>
    </div>
  );
}
