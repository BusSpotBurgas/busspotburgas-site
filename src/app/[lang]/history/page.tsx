import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BusSilhouette } from "@/components/BusSilhouette";
import { FleetGrid } from "@/components/FleetGrid";
import { OldFleetSearch } from "@/components/OldFleetSearch";
import { getFleet } from "@/lib/fleet";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { firstYear, lastYear, OLD_COUNT, OLD_FLEET, period } from "@/lib/old-fleet";

export async function generateMetadata({ params }: PageProps<"/[lang]/history">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).history.title };
}

const ERAS = [
  { until: 1980, bg: "60-те и 70-те", en: "1960s and 1970s" },
  { until: 1990, bg: "80-те", en: "1980s" },
  { until: 2000, bg: "90-те", en: "1990s" },
  { until: 9999, bg: "След 2000 г.", en: "After 2000" },
];

/** История: старият автопарк по модели + спрелите днешни коли със снимките им. */
export default async function HistoryPage({ params }: PageProps<"/[lang]/history">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const bg = lang === "bg";
  const [t, fleet] = await Promise.all([getDictionary(lang), getFleet(true)]);
  const models = fleet.models.filter((m) => fleet.vehicles.some((v) => v.model_id === m.id));
  const sorted = OLD_FLEET.filter((m) => m.slug !== "other-models").sort((a, b) => (firstYear(a) ?? 9998) - (firstYear(b) ?? 9998));
  const eras = ERAS.map((e, i) => ({ ...e, list: sorted.filter((m) => (firstYear(m) ?? 9998) < e.until && (firstYear(m) ?? 9998) >= (ERAS[i - 1]?.until ?? 0)) }));
  const others = OLD_FLEET.filter((m) => m.slug === "other-models");
  if (others.length) eras.push({ until: 0, bg: "Единични коли", en: "One-offs", list: others });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{t.history.title}</h1>
      <p className="mt-2 max-w-xl text-muted">
        {bg ? `${OLD_COUNT} стари коли на Бургасбус: какви са били, кога са карали и какво е станало с тях.` : `${OLD_COUNT} former Burgasbus vehicles: what they were, when they ran and what became of them.`}
      </p>
      <div className="mt-6">
        <OldFleetSearch lang={lang} names={Object.fromEntries(OLD_FLEET.map((m) => [m.slug, bg ? m.bg : m.en]))} />
      </div>
      {fleet.ok && fleet.vehicles.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 font-display text-xl font-bold">{bg ? "Спрели коли със снимки" : "Retired buses with photos"}</h2>
          <FleetGrid
            models={models}
            vehicles={fleet.vehicles}
            lang={lang}
            labels={{ all: t.fleet.all, beFirst: t.fleet.beFirst, count: t.fleet.count, photos: t.fleet.photos, status: t.status }}
          />
        </section>
      )}
      <div className="mt-10 space-y-10">
        {eras.filter((e) => e.list.length).map((e) => (
          <section key={e.en}>
            <h2 className="font-display text-xl font-bold">{bg ? e.bg : e.en}</h2>
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5">
              {e.list.map((m) => (
                <li key={m.slug}>
                  <Link href={`/${lang}/history/${m.slug}`} className="group block rounded-card">
                    <span className="grid aspect-[4/3] place-items-center rounded-2xl ring-1 ring-black/5 transition group-hover:ring-2 group-hover:ring-sea-500 dark:ring-white/10" style={{ background: `linear-gradient(160deg, ${m.color}14, ${m.color}2e)` }}>
                      <BusSilhouette kind={m.silhouette} color={m.color} className="w-3/4 opacity-90" />
                    </span>
                    <span className="mt-2.5 block px-0.5 font-semibold leading-snug">{bg ? m.bg : m.en}</span>
                    <span className="block px-0.5 text-[13px] tabular-nums text-muted">
                      {[m.cars.length === 1 ? (bg ? "1 кола" : "1 bus") : `${m.cars.length} ${bg ? "коли" : "buses"}`, period(firstYear(m), lastYear(m), bg)].filter(Boolean).join(" · ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-10 max-w-3xl text-xs text-muted">
        {bg ? "По данни от " : "Data from "}
        <a href="https://busphoto.eu/" target="_blank" rel="noopener" className="font-semibold underline">busphoto.eu</a>
        {bg ? ". Рисунките показват само вида на колата, не точния модел. Години липсват, където не са известни." : ". Drawings show the type of vehicle, not the exact model. Years are missing where unknown."}
      </p>
    </div>
  );
}
