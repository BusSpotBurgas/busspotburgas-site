import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LineRide } from "@/components/LineRide";
import { hasLocale } from "@/lib/i18n";
import { getPhotoMap } from "@/lib/photo-map";

export async function generateMetadata({ params }: PageProps<"/[lang]/lines/ride">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: lang === "bg" ? "Пътуване по линията" : "Ride a line" };
}

/** 3D пътуване по маршрута на линия: гледка от кабината или отвън, спирки, снимки по пътя. */
export default async function LineRidePage({ params }: PageProps<"/[lang]/lines/ride">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const bg = lang === "bg";
  const { markers } = await getPhotoMap();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Link href={`/${lang}/lines/map`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {bg ? "Карта на линиите" : "Lines map"}
      </Link>
      <h1 className="mt-2 font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{bg ? "Пътуване по линията" : "Ride a line"}</h1>
      <p className="mt-2 max-w-2xl text-muted">
        {bg ? "Избери линия и потегли. На спирките излизат снимки, направени там." : "Pick a line and set off. Photos taken at each stop appear along the way."}
      </p>
      <LineRide lang={lang} places={markers.map((m) => ({ at: [m.lat, m.lon], photos: m.photos.slice(0, 4) }))} />
      <p className="mt-4 text-xs text-muted">
        {bg
          ? "Улиците и сградите са от OpenStreetMap, 3D картата е от OpenFreeMap. Височините и фасадите са приблизителни. Снимките от улиците са от Mapillary. Бутонът „Street View“ отваря същото място в Google Maps."
          : "Streets and buildings come from OpenStreetMap, 3D map by OpenFreeMap. Heights and facades are approximate. Street photos come from Mapillary. “Street View” opens the same spot in Google Maps."}
      </p>
    </div>
  );
}
