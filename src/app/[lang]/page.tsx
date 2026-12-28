import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BurgasScene } from "@/components/BurgasScene";
import { BusSilhouette } from "@/components/BusSilhouette";
import { LedSign } from "@/components/LedSign";
import { NewYearCountdown } from "@/components/NewYear";
import { SofiaNow } from "@/components/SofiaNow";
import { PhotoCard } from "@/components/PhotoCard";
import { HeroMonthCard, MonthlyBlock } from "@/components/Monthly";
import { MembersOnly } from "@/components/MembersOnly";
import { PhotoOfDay } from "@/components/PhotoOfDay";
import { Suspense } from "react";
import { getFleet } from "@/lib/fleet";
import { getLatestPhotos, getPhotoTotal } from "@/lib/photos";
import { TopVehicleOfWeek } from "@/components/TopVehicles";
import { TopSpottersPodium } from "@/components/Crown";
import { HomePoll } from "@/components/HomePoll";
import { MissionCard } from "@/components/Mission";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth";
import { getFirstPhotoWinner, newYearMidnight, newYearOf } from "@/lib/new-year";
import { sofiaDay } from "@/lib/photo-shared";

/** Името на сайта за Google – иначе над резултата пише „Netlify“ (developers.google.com/search/docs/appearance/site-names). */
const SITE = process.env.URL ?? "https://busspotburgas.netlify.app";
const SITE_NAME = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "busspotburgas",
  alternateName: ["BusSpot Burgas", new URL(SITE).host],
  url: `${SITE}/`,
});

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, fleet, latest, photoTotal] = await Promise.all([getDictionary(lang), getFleet(), getLatestPhotos(8), getPhotoTotal()]);

  const active = fleet.vehicles.filter((v) => v.status === "run").length;
  const sign = latest
    .filter((p) => p.vehicles && p.place)
    .slice(0, 5)
    .map((p) => ({ line: /[0-9A-Za-zА-Яа-я]/.test(p.line) ? p.line : "", place: p.place, number: p.vehicles!.fleet_number }));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: SITE_NAME }} />
      <div className="lg:bg-[var(--sc-sky)]">
      <section className="relative mx-auto grid grid-cols-1 max-w-6xl lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-x-14 lg:px-4 lg:pt-10">
        <h1 className="bg-[var(--sc-sky)] px-5 pb-1 pt-7 font-display text-[clamp(1.5rem,7vw,2.6rem)] leading-[1.22] lg:row-start-2 lg:bg-transparent lg:p-0 lg:text-[clamp(2.3rem,3.6vw,3.2rem)]">
          {t.home.title.split(/(?<=\.) /).map((s) => (
            <span key={s} className="block">{s}</span>
          ))}
        </h1>
        <BurgasScene models={fleet.models} className="mb-5 h-[150px] bg-[var(--sc-sky)] sm:h-[200px] lg:hidden" />
        {/* Снимката на месеца (или водещата в момента) */}
        <div className="mx-5 aspect-[16/10] overflow-hidden rounded-3xl bg-canvas lg:mx-0 lg:aspect-auto lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:h-[540px]">
          <Suspense fallback={<div className="size-full animate-pulse bg-sea-50" />}>
            <HeroMonthCard lang={lang} t={t} />
          </Suspense>
        </div>
        <div className="mt-7 min-w-0 px-5 lg:col-start-1 lg:row-start-3 lg:mt-8 lg:px-0">
          {sign.length > 0 && (
            <>
              <LedSign items={sign} lang={lang} />
              <p className="mt-3 text-sm text-muted">{lang === "en" ? "Latest photographed buses, tap the sign to open one" : "Последно снимани коли, докосни табелата"}</p>
            </>
          )}
          <div className="mt-7 grid grid-cols-2 gap-3 lg:max-w-md">
            <Link href={`/${lang}/fleet`} className="grid min-h-12 place-items-center rounded-xl bg-sea-500 px-3 text-center font-semibold leading-tight text-white hover:bg-sea-600">
              {t.nav.fleet}
            </Link>
            <Suspense fallback={<span className="min-h-12 rounded-xl bg-canvas" />}>
              <JoinOrUpload lang={lang} join={t.home.ctaJoin} upload={t.upload.title} />
            </Suspense>
          </div>
        </div>
      </section>
      <BurgasScene models={fleet.models} className="-mt-8 hidden h-[clamp(230px,21vw,330px)] lg:block" />
      </div>

      <Suspense>
        <NewYear lang={lang} />
      </Suspense>

      <SofiaNow lang={lang} />

      {fleet.ok && (
        <p className="mx-auto max-w-6xl px-5 pt-16 font-display text-[clamp(1.25rem,5.4vw,2.2rem)] leading-[1.4] text-muted lg:px-4 lg:pt-24">
          {lang === "en" ? (
            <>
              <b className="font-semibold text-ink">{photoTotal}</b> photos of <b className="font-semibold text-ink">{fleet.vehicles.length}</b> buses, <b className="font-semibold text-ink">{active}</b> of them in service today
            </>
          ) : (
            <>
              <b className="font-semibold text-ink">{photoTotal}</b> снимки, <b className="font-semibold text-ink">{fleet.vehicles.length}</b> коли, от които <b className="font-semibold text-ink">{active}</b> са в движение
            </>
          )}
        </p>
      )}

      <section className="mx-auto max-w-6xl px-5 pt-16 lg:px-4 lg:pt-24">
        <h2 className="font-display text-[1.4rem] leading-tight lg:text-3xl">{t.home.latest}</h2>
        {latest.length ? (
          <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-6 lg:grid-cols-3 lg:gap-x-5 lg:gap-y-8">
            {latest.slice(0, 6).map((p, i) => (
              <li key={p.id} className={`reveal min-w-0 ${i % 3 === 0 ? "col-span-2 lg:col-span-1" : ""} ${i === 0 ? "lg:col-span-2 lg:row-span-2" : ""}`}>
                <PhotoCard p={p} lang={lang} former={t.photo.formerSpotter} big={i === 0} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-card border border-line bg-surface p-4 text-sm text-muted">
            {t.home.noPhotos}{" "}
            <Link href={`/${lang}/upload`} className="font-semibold text-sea-600 hover:underline">{t.upload.title} →</Link>
          </p>
        )}
      </section>

      <Suspense>
        <PhotoOfDay lang={lang} t={{ title: t.home.photoOfDay, likes: t.home.likes, by: t.home.by, former: t.photo.formerSpotter }} />
      </Suspense>

      <Suspense>
        <MissionCard lang={lang} t={t.collect} />
      </Suspense>

      <Suspense>
        <TopVehicleOfWeek lang={lang} t={t.top} />
      </Suspense>

      <Suspense>
        <TopSpottersPodium lang={lang} />
      </Suspense>

      <Suspense>
        <HomePoll lang={lang} />
      </Suspense>

      <Suspense>
        <MembersOnly lang={lang} t={t} show="none">
          <MonthlyBlock lang={lang} t={t} />
        </MembersOnly>
      </Suspense>

      <section className="mx-auto max-w-6xl px-5 pt-16 lg:px-4 lg:pt-24">
        <h2 className="font-display text-[1.4rem] leading-tight lg:text-3xl">{t.home.modelsTitle}</h2>
        {fleet.ok ? (
          <ul className="mt-4 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {fleet.models.map((m) => {
              const n = fleet.vehicles.filter((v) => v.model_id === m.id).length;
              return (
                <li key={m.id} className="flex items-center gap-4 border-t border-line py-3.5">
                  <div className="grid h-14 w-24 shrink-0 place-items-center rounded-xl" style={{ background: `${m.color}1a` }}>
                    <BusSilhouette kind={m.silhouette} color={m.color} className="w-20" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{m.name}</p>
                    <p className="text-sm text-muted">
                      {lang === "bg" ? m.type_bg : m.type_en} · <span className="num font-semibold text-ink">{n}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 rounded-card border border-line bg-sand p-4 text-sm">{t.fleet.dbMissing}</p>
        )}
      </section>
    </>
  );
}

/** 🎆 Само от 31 декември до 3 януари */
async function NewYear({ lang }: { lang: string }) {
  await connection(); // днешната дата – при всяко отваряне
  const year = newYearOf(sofiaDay());
  if (!year) return null;
  return <NewYearCountdown lang={lang} year={year} midnight={newYearMidnight(year)} winner={await getFirstPhotoWinner(year)} />;
}

/** Влязъл → „Качи снимка“; гост → „Създай профил“. */
async function JoinOrUpload({ lang, join, upload }: { lang: string; join: string; upload: string }) {
  const user = await getCurrentUser();
  return (
    <Link href={`/${lang}/${user ? "upload" : "register"}`} className="grid min-h-12 place-items-center rounded-xl border border-line bg-canvas px-3 text-center font-semibold leading-tight hover:border-sea-300">
      {user ? upload : join}
    </Link>
  );
}
