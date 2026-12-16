import Link from "next/link";
import { notFound } from "next/navigation";
import { BusSilhouette } from "@/components/BusSilhouette";
import { IconArrow } from "@/components/icons";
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

export default async function HomePage({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, fleet, latest, photoTotal] = await Promise.all([getDictionary(lang), getFleet(), getLatestPhotos(8), getPhotoTotal()]);

  const active = fleet.vehicles.filter((v) => v.status === "run").length;
  const stats = [
    { value: fleet.vehicles.length, label: t.home.statVehicles },
    { value: fleet.models.length, label: t.home.statModels },
    { value: active, label: t.home.statActive },
    { value: photoTotal.toLocaleString("bg-BG"), label: t.home.statPhotos },
  ];

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-sea-50 to-canvas">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:py-16 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-sea-500">{t.home.kicker}</p>
            <h1 className="mt-3 font-display text-[2rem] font-extrabold leading-[1.1] tracking-tight text-balance sm:text-5xl">
              {t.home.title}
            </h1>
            <p className="mt-4 max-w-lg text-lg text-muted text-pretty">{t.home.lead}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href={`/${lang}/fleet`}
                className="inline-flex items-center gap-2 rounded-xl bg-sea-500 px-5 py-3 font-semibold text-white shadow-lift transition hover:bg-sea-600"
              >
                {t.home.ctaFleet} <IconArrow className="size-4" />
              </Link>
              <Suspense fallback={<JoinOrProfileView lang={lang} label={t.home.ctaJoin} href={`/${lang}/register`} />}>
                <JoinOrProfile lang={lang} join={t.home.ctaJoin} />
              </Suspense>
            </div>
            {fleet.ok && (
              <dl className="mt-10 flex flex-wrap gap-x-8 gap-y-4">
                {stats.map((s) => (
                  <div key={s.label}>
                    <dt className="sr-only">{s.label}</dt>
                    <dd className="num text-3xl font-bold text-ink">{s.value}</dd>
                    <dd className="text-sm text-muted">{s.label}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          {/* Снимката на месеца (или водещата в момента) */}
          <div className="relative aspect-video">
            <div className="absolute inset-0 rotate-2 rounded-[28px] bg-sea-500/10" />
            <div className="absolute inset-0 overflow-hidden rounded-[28px] border border-line bg-surface shadow-lift">
              <Suspense fallback={<div className="size-full animate-pulse bg-sea-50" />}>
                <HeroMonthCard lang={lang} t={t} />
              </Suspense>
            </div>
          </div>
        </div>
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

      <section className="mx-auto max-w-6xl px-4 pt-6">
        <h2 className="font-display text-2xl font-bold tracking-tight">{t.home.latest}</h2>
        {latest.length ? (
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {latest.map((p) => (
              <PhotoCard key={p.id} p={p} lang={lang} former={t.photo.formerSpotter} />
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-card border border-line bg-surface p-4 text-sm text-muted">
            {t.home.noPhotos}{" "}
            <Link href={`/${lang}/upload`} className="font-semibold text-sea-600 hover:underline">{t.upload.title} →</Link>
          </p>
        )}
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-10">
        <h2 className="font-display text-2xl font-bold tracking-tight">{t.home.modelsTitle}</h2>
        {fleet.ok ? (
          <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fleet.models.map((m) => {
              const n = fleet.vehicles.filter((v) => v.model_id === m.id).length;
              return (
                <li key={m.id} className="flex items-center gap-4 rounded-card border border-line bg-surface p-4 shadow-card">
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

/** Влязъл → „Моят профил“ (и „Качи снимка“); гост → „Създай профил“. */
async function JoinOrProfile({ lang, join }: { lang: string; join: string }) {
  const user = await getCurrentUser();
  if (!user) return <JoinOrProfileView lang={lang} label={join} href={`/${lang}/register`} />;
  const bg = lang !== "en";
  return (
    <>
      <JoinOrProfileView lang={lang} label={`👤 ${bg ? "Моят профил" : "My profile"}`} href={`/${lang}/me`} />
      <JoinOrProfileView lang={lang} label={`📸 ${bg ? "Качи снимка" : "Upload a photo"}`} href={`/${lang}/upload`} />
    </>
  );
}

function JoinOrProfileView({ label, href }: { lang: string; label: string; href: string }) {
  return (
    <Link href={href} className="inline-flex items-center rounded-xl border border-line bg-surface px-5 py-3 font-semibold text-ink transition hover:border-sea-300">
      {label}
    </Link>
  );
}
