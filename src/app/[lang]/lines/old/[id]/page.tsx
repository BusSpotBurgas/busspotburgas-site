import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DirectionBlock } from "@/components/LineDirection";
import { OldLineBadge } from "@/components/OldLineBadge";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { getOldLine } from "@/lib/old-lines";

type Props = PageProps<"/[lang]/lines/old/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, id } = await params;
  if (!hasLocale(lang)) return {};
  return { title: lang === "bg" ? `Стара линия ${decodeURIComponent(id)}` : `Former line ${decodeURIComponent(id)}` };
}

export default async function OldLinePage({ params }: Props) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-10" />}>
      <OldLine params={params} />
    </Suspense>
  );
}

async function OldLine({ params }: { params: Props["params"] }) {
  const { lang, id } = await params;
  if (!hasLocale(lang)) notFound();
  const line = getOldLine(decodeURIComponent(id));
  if (!line) notFound();
  const t = await getDictionary(lang);
  const bg = lang === "bg";
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <Link href={`/${lang}/lines/old`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {bg ? "Старите линии" : "Former lines"}
      </Link>
      <div className="mt-4 flex items-center gap-4">
        <OldLineBadge id={line.id} color={line.color} size="lg" />
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            {bg ? "Стара линия" : "Former line"} {line.id}
          </h1>
          <p className="text-muted">{line.name}</p>
        </div>
      </div>
      <Link href={`/${lang}/lines/map?net=old&line=${encodeURIComponent(line.id)}`} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-sea-600 px-4 font-semibold text-white hover:bg-sea-700">
        🗺️ {bg ? "Виж маршрута на картата" : "See the route on the map"}
      </Link>
      <div className="mt-5 space-y-2 rounded-card border border-sea-500/30 bg-sea-50 p-4 text-sm">
        <p>{bg ? "Това разписание вече не важи: старата мрежа спря на 25.11.2016 г." : "This timetable is no longer valid: the old network ended on 25 November 2016."}</p>
        {line.approx === "path" && <p>{bg ? "Спирките са приблизителни: няма GPS запис и са подбрани по описания маршрут." : "Stops are approximate: no GPS log exists, so they follow the described route."}</p>}
        {line.note && <p>{line.note}</p>}
      </div>
      <div className="mt-8 space-y-10">
        {line.directions.map((d) => (
          <DirectionBlock key={d.direction} d={d} t={t} streets={d.streets} empty={bg ? "Разписанието не е запазено." : "No timetable survives."} />
        ))}
      </div>
      <p className="mt-10 text-xs text-muted">{bg ? "По данни на Бургасбус от стария им сайт." : "Based on data from the former Burgasbus website."}</p>
    </div>
  );
}
