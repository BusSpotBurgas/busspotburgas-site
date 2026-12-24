import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LinesMap } from "@/components/LinesMap";
import { hasLocale } from "@/lib/i18n";
import { getLines, getLineTimes } from "@/lib/lines";

export async function generateMetadata({ params }: PageProps<"/[lang]/lines/map">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: lang === "bg" ? "Карта на линиите" : "Lines map" };
}

/** Интерактивна карта: маршрутите на днешните линии, спирките и следващите автобуси по разписание. */
export default async function LinesMapPage({ params }: PageProps<"/[lang]/lines/map">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const bg = lang === "bg";
  const [{ lines }, times] = await Promise.all([getLines(), getLineTimes()]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Link href={`/${lang}/lines`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {bg ? "Всички линии" : "All lines"}
      </Link>
      <h1 className="mt-2 font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{bg ? "Карта на линиите" : "Lines map"}</h1>
      <p className="mt-2 max-w-2xl text-muted">
        {bg ? "Избери линия, за да видиш маршрута ѝ. Докосни спирка, за да видиш кои линии минават там сега и кои са минавали до 2016 г." : "Pick a line to see its route. Tap a stop to see which lines serve it now and which did until 2016."}
      </p>
      <LinesMap lang={lang} order={lines.map((l) => l.id)} times={times} />
      <p className="mt-4 text-xs text-muted">
        {bg
          ? "Спирки и разписания: Бургасбус, чрез livetransport.eu. Маршрутите са сметнати по улиците от OpenStreetMap и на места може леко да се различават. Часовете са по разписание, не на живо. Старите линии: GPS записи и разписания от стария сайт на Бургасбус (в сила до 25.11.2016 г.)."
          : "Stops and timetables: Burgasbus via livetransport.eu. Routes are computed along OpenStreetMap streets and may differ slightly. Times are scheduled, not live. Old lines: GPS logs and timetables from the former Burgasbus website (valid until 25 Nov 2016)."}
      </p>
    </div>
  );
}
