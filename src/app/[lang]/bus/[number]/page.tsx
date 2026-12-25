import type { Metadata } from "next";
import { agoText, RARITY_ICON } from "@/lib/rarity";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { BusSilhouette } from "@/components/BusSilhouette";
import { GalleryTabs } from "@/components/GalleryTabs";
import { PhotoCard } from "@/components/PhotoCard";
import { Avatar } from "@/components/Avatar";
import { MembersOnly } from "@/components/MembersOnly";
import { BeforeAfter } from "@/components/BeforeAfter";
import { DescriptionEditor, FollowButton, LeaveVehicle, RateForm, RequestPartner } from "@/components/Social";
import { AdminHolders } from "@/components/AdminHolders";
import { getCurrentUser } from "@/lib/auth";
import { getFleet } from "@/lib/fleet";
import { fmt } from "@/lib/fmt";
import { getDictionary, hasLocale, type Dictionary, type Locale } from "@/lib/i18n";
import { PHOTO_KINDS, publicPhotoUrl } from "@/lib/photo-shared";
import { getVehiclePage, type Holder } from "@/lib/photos";
import { HashFocus } from "@/components/HashFocus";
import { RatingAccess } from "@/components/RatingAccess";
import { adsTimeline, getRatingAccess, getVehicleSocial, getViewerVehicle, type RatingStats } from "@/lib/social";
import { createSessionClient, createPublicClient } from "@/lib/supabase/server";
import { VideoForm } from "@/components/GameClient";
import { FavoriteButton } from "@/components/Extras";
import { EventAdmin, EventForm } from "@/components/Chronicle";
import { EVENT_ICON, EVENT_LABEL, type EventKind } from "@/lib/chronicle-shared";
import { ReportVehicle } from "@/components/VehicleReport";
import { getVehicleVideos, youtubeId, type Video } from "@/lib/game";

export async function generateMetadata({ params }: PageProps<"/[lang]/bus/[number]">): Promise<Metadata> {
  const { number } = await params;
  const data = await getVehiclePage(number);
  if (!data) return {};
  const cover = data.photos[0];
  return {
    title: `№ ${number}`,
    openGraph: cover ? { images: [publicPhotoUrl(cover.id, "display")] } : undefined,
  };
}

export default async function BusPage({ params }: PageProps<"/[lang]/bus/[number]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-5xl animate-pulse px-4 py-8" />}>
      <Bus params={params} />
    </Suspense>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <div className="flex justify-between gap-4 border-b border-line py-2 text-sm last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function Card({ title, children, id }: { title: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="mb-3 font-display text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** Черти със звезди + голяма обща средна. */
function RatingSummary({ stats, t }: { stats: RatingStats; t: Dictionary["social"] }) {
  if (!stats || !stats.votes) return <p className="text-sm text-muted">{t.noRatings}</p>;
  const rows = [
    ["look", stats.look],
    ["comfort", stats.comfort],
    ["sound", stats.sound],
  ] as const;
  return (
    <div className="flex gap-5">
      <div className="text-center">
        <p className="num text-5xl font-extrabold">{Number(stats.overall).toFixed(1)}</p>
        <p className="text-stop">{"★".repeat(Math.round(Number(stats.overall)))}<span className="text-line">{"★".repeat(5 - Math.round(Number(stats.overall)))}</span></p>
        <p className="text-xs text-muted">{stats.votes} {t.votes}</p>
      </div>
      <dl className="flex-1 space-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="flex justify-between text-xs text-muted"><span>{t[k]}</span><span>{Number(v).toFixed(1)}</span></dt>
            <dd className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-stop" style={{ width: `${(Number(v) / 5) * 100}%` }} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

async function Bus({ params }: { params: PageProps<"/[lang]/bus/[number]">["params"] }) {
  const { lang, number } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, data, fleet] = await Promise.all([getDictionary(lang as Locale), getVehiclePage(number), getFleet()]);
  if (!data) notFound();
  const { vehicle: v, photos, holders } = data;
  const [social, videos] = await Promise.all([getVehicleSocial(v.id, v.fleet_number), getVehicleVideos(v.id, v.fleet_number)]);
  const model = fleet.models.find((m) => m.id === v.model_id);
  const hero = photos.find((p) => p.kind === "exterior") ?? photos[0];
  const owners = holders.filter((h) => h.role === "owner");
  const partners = holders.filter((h) => h.role === "partner");
  const color = model?.color ?? "#0B6FA4";
  const ads = adsTimeline(photos);
  const date = (s: string) => new Date(s).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB");
  const rar = data.rarity;
  const active = ["run", "new", "stop", "service"].includes(v.status);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-5 pb-6 sm:py-8">
      <section className="relative">
        {hero ? (
          <Link href={`/${lang}/photo/${hero.id}`} className="-mx-5 block aspect-[4/3] overflow-hidden bg-night sm:mx-0 sm:aspect-video sm:rounded-3xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={publicPhotoUrl(hero.id, "display")} alt={`№ ${v.fleet_number}`} className="size-full object-cover" />
          </Link>
        ) : (
          <div className="-mx-5 grid aspect-video place-items-center overflow-hidden sm:mx-0 sm:rounded-3xl" style={{ background: `linear-gradient(160deg, ${color}14, ${color}33)` }}>
            {model && <BusSilhouette kind={model.silhouette} color={color} className="w-2/3 max-w-md" />}
          </div>
        )}
        <div className="flex flex-wrap items-end justify-between gap-5 pt-5">
          <div>
            <h1 className="num text-[clamp(2.4rem,11vw,4rem)] leading-none">{v.fleet_number}</h1>
            <p className="mt-3 text-muted">
              <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: color }} />
              {model?.name} · {t.status[v.status]}
              {v.old_numbers.length > 0 && <span> · {t.bus.formerly} {v.old_numbers.join(", ")}</span>}
            </p>
            {active && (
              <p className="mt-2 inline-flex flex-wrap items-center gap-x-2 rounded-xl bg-canvas px-3 py-2 text-sm" title={t.rarity.hint}>
                <b>
                  {RARITY_ICON[rar.level]} {t.rarity[rar.level]}
                </b>
                {rar.photos > 0 && (
                  <span className="text-muted">
                    · {fmt(t.rarity.stats, { n: `${rar.photos} ${rar.photos === 1 ? t.rarity.photo1 : t.rarity.photos}`, s: `${rar.spotters} ${rar.spotters === 1 ? t.rarity.spotter1 : t.rarity.spotters}` })}
                    {rar.days !== null && <> · {t.rarity.last} {agoText(rar.days, lang)}</>}
                  </span>
                )}
              </p>
            )}
            {active && rar.photos > 0 && rar.days !== null && rar.days >= 30 && (
              <Link href={`/${lang}/upload?bus=${v.fleet_number}`} className="mt-2 flex w-fit items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100">
                ⏳ {lang === "en" ? `Not photographed for ${rar.days} days – go get it!` : `Не е снимана от ${rar.days} дни – снимай я!`} 📸
              </Link>
            )}
          </div>
          <div className="grid w-full grid-cols-2 gap-2 text-center sm:flex sm:w-auto sm:flex-wrap">
            <Suspense>
              <ViewerFollow fleet={v.fleet_number} t={t} />
              <ViewerFavorite fleet={v.fleet_number} t={t} />
            </Suspense>
            <Link href={`/${lang}/upload?bus=${v.fleet_number}`} className="rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white hover:bg-sea-600">
              {photos.length ? t.bus.upload : t.bus.beFirst}
            </Link>
            <Link href={`/${lang}/requests?fleet=${v.fleet_number}`} className="rounded-xl border border-line bg-canvas px-4 py-2.5 font-semibold hover:border-sea-300">
              {lang === "en" ? "Request a photo" : "Поискай снимка"}
            </Link>
            <Link href={`/${lang}/sticker?bus=${v.fleet_number}`} className="rounded-xl border border-line bg-canvas px-4 py-2.5 font-semibold hover:border-sea-300">
              {lang === "en" ? "QR sticker" : "Стикер"}
            </Link>
          </div>
        </div>
      </section>

      <Suspense>
        <OpenRequests vehicleId={v.id} fleet={v.fleet_number} lang={lang} />
      </Suspense>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="min-w-0 space-y-6">
          {/* Титуляри, описание и оценки – само за регистрирани */}
          <Suspense>
          <MembersOnly lang={lang} t={t} show="card" next={`/${lang}/bus/${v.fleet_number}`}>
          <div className="space-y-6">
          <Card title={t.bus.holders}>
            {social.election && (
              <p className="mb-3 rounded-lg bg-sand p-2 text-xs">🗳 {t.social.vote} · {fmt(t.social.votesUntil, { date: date(social.election.ends_at) })}</p>
            )}
            {owners.length || partners.length ? (
              <ul className="space-y-2">
                {[...owners, ...partners].map((h) => (
                  <HolderRow key={h.user_id} h={h} lang={lang} t={t} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">{t.bus.noHolder}</p>
            )}
            <Suspense>
              <ViewerHolder vehicleId={v.id} fleet={v.fleet_number} hasOwner={owners.length > 0} active={["run", "new", "stop", "service"].includes(v.status)} t={t} />
            </Suspense>
            <Suspense>
              <AdminHoldersPanel fleet={v.fleet_number} holders={[...owners, ...partners]} t={t} />
            </Suspense>
          </Card>

          <Card title={t.social.description}>
            {social.description ? <p className="whitespace-pre-line text-sm">{social.description}</p> : <p className="text-sm text-muted">{t.social.noDescription}</p>}
            <Suspense>
              <ViewerDescription vehicleId={v.id} fleet={v.fleet_number} current={social.description} ownerIds={owners.map((o) => o.user_id)} t={t} />
            </Suspense>
          </Card>

          <Card title={t.social.ratings} id="ratings">
            <RatingSummary stats={social.stats} t={t.social} />
            <div className="mt-4 border-t border-line pt-4">
              <Suspense>
                <ViewerRating vehicleId={v.id} fleet={v.fleet_number} lang={lang} t={t} />
              </Suspense>
            </div>
            <Suspense>
              <ViewerRatingAccess vehicleId={v.id} fleet={v.fleet_number} lang={lang} holders={holders.map((h) => h.user_id)} />
            </Suspense>
          </Card>
          </div>
          </MembersOnly>
          </Suspense>

          <Card title={t.bus.data}>
            <dl>
              <Row label={t.bus.model}>{model?.name}</Row>
              <Row label={t.bus.status}>{t.status[v.status]}</Row>
              <Row label={t.bus.reg}>{v.reg_number}</Row>
              <Row label={t.bus.garage}>{v.garage}</Row>
              <Row label={t.bus.built}>{v.built_year}</Row>
              <Row label={t.bus.since}>{v.in_service_since ?? model?.since}</Row>
              <Row label={t.bus.oldNumbers}>{v.old_numbers.length ? v.old_numbers.join(", ") : null}</Row>
              <Row label={t.bus.length}>{v.length_m ? `${v.length_m} m` : null}</Row>
              <Row label={t.bus.doors}>{v.doors}</Row>
              <Row label={t.bus.seats}>{v.seats}</Row>
              <Row label={t.bus.fuel}>{v.fuel}</Row>
            </dl>
            <div className="mt-3 border-t border-line pt-3">
              <Suspense>
                <ViewerReport fleet={v.fleet_number} lang={lang} />
              </Suspense>
            </div>
          </Card>

          <Card title={t.social.ads}>
            {ads.length === 0 ? (
              <p className="text-sm text-muted">{t.social.noAds}</p>
            ) : (
              <ol className="space-y-3 border-l-2 border-sea-100 pl-4">
                {ads.map((a) => (
                  <li key={a.ad} className="relative">
                    <span className="absolute -left-[1.4rem] top-2 size-2.5 rounded-full bg-sea-500" />
                    <Link href={`/${lang}/photo/${a.photo}`} className="flex items-center gap-3 rounded-lg p-1 hover:bg-canvas">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={publicPhotoUrl(a.photo, "thumb")} alt="" className="aspect-video w-24 shrink-0 rounded-md object-cover" loading="lazy" />
                      <span className="text-sm">
                        <b>📢 {a.ad}</b>
                        <br />
                        <span className="text-xs text-muted">{t.social.adFrom} {date(a.from)} {t.social.adTo} {date(a.to)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Suspense fallback={<div className="h-32 animate-pulse rounded-card bg-surface" />}>
            <ChronicleCard vehicleId={v.id} fleet={v.fleet_number} lang={lang} holderIds={holders.map((h) => h.user_id)} />
          </Suspense>
        </div>

        <section className="min-w-0">
          <h2 className="mb-3 font-display text-lg font-bold">
            {t.bus.gallery} <span className="text-muted">· {photos.length}</span>
          </h2>
          {(() => {
            // „Преди и сега“ – само от снимките отвън, от най-старата към най-новата
            const when = (p: { shot_on: string | null; created_at: string }) => p.shot_on ?? p.created_at;
            const ext = photos.filter((p) => p.kind === "exterior").sort((x, y) => when(x).localeCompare(when(y)));
            return ext.length >= 2 ? (
              <div className="mb-5">
                <BeforeAfter
                  photos={ext.map((p) => ({ id: p.id, url: publicPhotoUrl(p.id, "display"), date: date(p.shot_on ? `${p.shot_on}T12:00:00Z` : p.created_at), ad: p.ad }))}
                  t={t.beforeAfter}
                />
              </div>
            ) : null;
          })()}
          {photos.length === 0 && <p className="mb-4 rounded-card border border-line bg-surface p-6 text-center text-muted">{t.bus.noPhotos}</p>}
          {(
            <GalleryTabs
              tabs={[
                ...PHOTO_KINDS.map((k) => {
                  const list = photos.filter((p) => p.kind === k);
                  return {
                    id: k,
                    label: t.kinds[k],
                    count: list.length,
                    content: list.length ? (
                      <div className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
                        {list.map((p) => (
                          <PhotoCard key={p.id} p={p} lang={lang} showNumber={false} former={t.photo.formerSpotter} />
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted">{t.bus.noPhotos}</p>
                    ),
                  };
                }),
                {
                  id: "video",
                  label: t.video.tab,
                  count: videos.length,
                  content: (
                    <div className="space-y-4">
                      <VideoList videos={videos} t={t} />
                      <Suspense>
                        <ViewerVideoForm fleet={v.fleet_number} t={t} />
                      </Suspense>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </section>
      </div>
    </div>
  );
}

function HolderRow({ h, lang, t }: { h: Holder; lang: string; t: Dictionary }) {
  return (
    <li className="flex items-center gap-3">
      <Link href={`/${lang}/spotter/${h.user_id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1.5 hover:bg-canvas">
        <Avatar url={h.avatar_url} name={h.display_name} size="size-10 text-base" uid={h.user_id} />
        <span className="truncate font-semibold">{h.display_name}</span>
        <span className="ml-auto shrink-0 text-xs text-muted">{h.role === "owner" ? t.bus.owner : t.bus.partner}</span>
      </Link>
    </li>
  );
}

// Хроника на колата: катастрофи, ремонти, боядисване… (титулярите пишат, админ одобрява)
async function ChronicleCard({ vehicleId, fleet, lang, holderIds }: { vehicleId: number; fleet: string; lang: string; holderIds: string[] }) {
  const user = await getCurrentUser();
  const db = await createSessionClient();
  const { data } = await db
    .from("vehicle_events")
    .select("id,event_date,kind,text,source_url,status,profiles:user_id(display_name)")
    .eq("vehicle_id", vehicleId)
    .neq("status", "rejected")
    .order("event_date", { ascending: false })
    .limit(100);
  const L = lang === "en" ? "en" : "bg";
  const isAdmin = user?.profile.role === "admin" && user.aal === "aal2";
  const canWrite = Boolean(user && (isAdmin || holderIds.includes(user.id)));
  const rows = (data ?? []) as unknown as { id: number; event_date: string; kind: EventKind; text: string; source_url: string | null; status: string; profiles: { display_name: string | null } | null }[];
  if (!rows.length && !canWrite) return null;
  return (
    <section className="rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="mb-3 font-display text-lg font-bold">📜 {L === "bg" ? "Хроника на колата" : "Bus chronicle"}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{L === "bg" ? "Още няма записи. Като титуляр можеш да добавиш ремонти, катастрофи, боядисване…" : "No entries yet."}</p>
      ) : (
        <ol className="space-y-3 border-l-2 border-sea-100 pl-4">
          {rows.map((e) => (
            <li key={e.id} className={`relative text-sm ${e.status === "pending" ? "opacity-70" : ""}`}>
              <span className="absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full bg-sea-500" />
              <p className="text-xs text-muted">
                {e.event_date.split("-").reverse().join(".")} · {EVENT_ICON[e.kind]} {EVENT_LABEL[L][e.kind]}
                {e.profiles?.display_name ? ` · ${e.profiles.display_name}` : ""}
                {e.status === "pending" && <b className="ml-1 text-amber-700">· {L === "bg" ? "чака одобрение" : "pending"}</b>}
              </p>
              <p className="break-words">{e.text}</p>
              {e.source_url && (
                <a href={e.source_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="inline-block max-w-full truncate text-xs font-semibold text-sea-600 hover:underline">
                  🔗 {lang === "en" ? "Source" : "Източник"}: {e.source_url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}
                </a>
              )}
              {isAdmin && <EventAdmin id={e.id} status={e.status} lang={lang} />}
            </li>
          ))}
        </ol>
      )}
      {canWrite && <EventForm fleet={fleet} lang={lang} isAdmin={isAdmin} />}
    </section>
  );
}

/** Само за влезли: „Има грешка в данните?“ */
async function ViewerReport({ fleet, lang }: { fleet: string; lang: string }) {
  const user = await getCurrentUser();
  return user ? <ReportVehicle fleet={fleet} lang={lang} /> : null;
}

// Отворени заявки за снимка на тази кола
async function OpenRequests({ vehicleId, fleet, lang }: { vehicleId: number; fleet: string; lang: string }) {
  const db = createPublicClient();
  const { data } = await db.from("photo_requests").select("id,text").eq("vehicle_id", vehicleId).eq("status", "open").order("created_at").limit(5);
  if (!data?.length) return null;
  const bg = lang !== "en";
  return (
    <section className="rounded-card border border-sea-300 bg-sea-50 p-4">
      <p className="font-semibold">📣 {bg ? "Спотъри искат снимка на тази кола:" : "Spotters want a photo of this bus:"}</p>
      <ul className="mt-1 list-disc pl-5 text-sm">
        {data.map((r) => (
          <li key={r.id as number} className="break-words">{r.text as string}</li>
        ))}
      </ul>
      <Link href={`/${lang}/upload?bus=${fleet}`} className="mt-2 inline-block text-sm font-semibold text-sea-700 hover:underline">
        📸 {bg ? "Качи снимка и вземи +15 т. →" : "Upload a photo and get +15 pts →"}
      </Link>
    </section>
  );
}

// ── Части според това кой гледа (четат сесията → в <Suspense>) ───────────

/** Само за админа: смяна, махане и добавяне на титуляри (вкл. няколко собственика). */
async function AdminHoldersPanel({ fleet, holders, t }: { fleet: string; holders: Holder[]; t: Dictionary }) {
  const user = await getCurrentUser();
  if (user?.profile.role !== "admin" || user.aal !== "aal2") return null;
  const db = await createSessionClient();
  const { data } = await db.from("profiles").select("id,display_name").not("display_name", "is", null).order("display_name").limit(2000);
  const users = (data ?? []).map((p) => ({ id: p.id as string, name: p.display_name as string }));
  return (
    <AdminHolders
      fleet={fleet}
      holders={holders.map((h) => ({ user_id: h.user_id, name: h.display_name ?? "—", role: h.role }))}
      users={users}
      t={t.adminHolders}
    />
  );
}

async function ViewerFollow({ fleet, t }: { fleet: string; t: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const db = await createSessionClient();
  const { data } = await db.from("follows").select("target_id").eq("user_id", user.id).eq("target_type", "vehicle").eq("target_id", fleet).maybeSingle();
  return <FollowButton type="vehicle" id={fleet} following={Boolean(data)} t={t.social} />;
}

async function ViewerFavorite({ fleet, t }: { fleet: string; t: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const db = await createSessionClient();
  const { data } = await db.from("favorites").select("vehicle_id,vehicles!inner(fleet_number)").eq("user_id", user.id).eq("vehicles.fleet_number", fleet).maybeSingle();
  return <FavoriteButton fleet={fleet} on={Boolean(data)} t={t.extras.fav} />;
}

async function ViewerHolder({ vehicleId, fleet, hasOwner, active, t }: { vehicleId: number; fleet: string; hasOwner: boolean; active: boolean; t: Dictionary }) {
  const user = await getCurrentUser();
  if (!user || user.profile.onboarding_step !== "done") return null;
  if (user.profile.role !== "admin" && (!user.profile.approved || !user.perms.includes("holders"))) return null;
  const view = await getViewerVehicle(user.id, vehicleId, fleet);
  if (view.role) return <div className="mt-3 text-right"><LeaveVehicle fleet={fleet} t={t.social} /></div>;
  if (hasOwner && active) return <div className="mt-3"><RequestPartner fleet={fleet} pending={view.invitePending} t={t.social} /></div>;
  return null;
}

async function ViewerDescription({ vehicleId, fleet, current, ownerIds, t }: { vehicleId: number; fleet: string; current: string | null; ownerIds: string[]; t: Dictionary }) {
  const user = await getCurrentUser();
  if (!user || !ownerIds.includes(user.id)) return null;
  void vehicleId;
  return <DescriptionEditor fleet={fleet} current={current} t={t.social} isAdmin={user.profile.role === "admin" && user.aal === "aal2"} />;
}

async function ViewerRating({ vehicleId, fleet, lang, t }: { vehicleId: number; fleet: string; lang: string; t: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) {
    return <Link href={`/${lang}/login`} className="text-sm font-semibold text-sea-600 hover:underline">{t.social.loginToRate}</Link>;
  }
  if (!user.perms.includes("rate")) return null; // ролята не позволява оценки
  const view = await getViewerVehicle(user.id, vehicleId, fleet);
  return <RateForm fleet={fleet} initial={view.rating} t={t.social} />;
}

/** Кой е оценил: разрешението на влезлия + чакащите въпроси към титуляря. */
async function ViewerRatingAccess({ vehicleId, fleet, lang, holders }: { vehicleId: number; fleet: string; lang: string; holders: string[] }) {
  const user = await getCurrentUser();
  if (!user || (user.profile.role !== "admin" && !user.profile.approved)) return null;
  const data = await getRatingAccess(user.id, vehicleId, user.profile.role === "admin" && user.aal === "aal2");
  if (!data) return null;
  const isHolder = holders.includes(user.id);
  return (
    <div className="mt-4 border-t border-line pt-4">
      <HashFocus />
      <RatingAccess fleet={fleet} lang={lang} isHolder={isHolder} hasHolder={holders.length > 0} access={data.access} asks={isHolder ? data.asks : []} />
    </div>
  );
}

function VideoList({ videos, t }: { videos: Video[]; t: Dictionary }) {
  if (!videos.length) return <p className="text-sm text-muted">{t.video.none}</p>;
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {videos.map((v) => {
        const yt = v.provider === "youtube" ? youtubeId(v.url) : null;
        return (
          <li key={v.id} className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {yt ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${yt}`}
                title="YouTube"
                loading="lazy"
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="aspect-video w-full"
              />
            ) : (
              <a href={v.url} target="_blank" rel="noopener noreferrer nofollow" className="flex aspect-video items-center justify-center gap-2 bg-night font-semibold text-white">
                ▶ {t.video.open}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

async function ViewerVideoForm({ fleet, t }: { fleet: string; t: Dictionary }) {
  const user = await getCurrentUser();
  if (!user || !user.emailConfirmed) return null;
  return <VideoForm fleet={fleet} t={t.video} />;
}
