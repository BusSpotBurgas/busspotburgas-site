import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OldLineBadge } from "@/components/OldLineBadge";
import { hasLocale } from "@/lib/i18n";
import { OLD_LINES, VILLAGE_LINES } from "@/lib/old-lines";

export async function generateMetadata({ params }: PageProps<"/[lang]/lines/old">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: lang === "bg" ? "Старите линии" : "Former lines" };
}

/** Линиите на Бургас до 25.11.2016 г. */
export default async function OldLinesPage({ params }: PageProps<"/[lang]/lines/old">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const bg = lang === "bg";
  const groups = [
    { title: bg ? "Автобусни линии" : "Bus lines", list: OLD_LINES.filter((l) => l.kind !== "trolley") },
    { title: bg ? "Тролейбусни линии" : "Trolleybus lines", list: OLD_LINES.filter((l) => l.kind === "trolley") },
  ];
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Link href={`/${lang}/lines`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {bg ? "Днешните линии" : "Today's lines"}
      </Link>
      <h1 className="mt-2 font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{bg ? "Старите линии" : "Former lines"}</h1>
      <p className="mt-2 max-w-xl text-muted">
        {bg ? "Така се пътуваше в Бургас до 25 ноември 2016 г. На следващия ден тръгна новата мрежа." : "How Burgas travelled until 25 November 2016. The new network started the next day."}
      </p>
      <Link href={`/${lang}/lines/map?net=old`} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-sea-600 px-4 font-semibold text-white hover:bg-sea-700">
        🗺️ {bg ? "Виж ги на картата" : "See them on the map"}
      </Link>
      <div className="mt-8 space-y-10">
        {groups.map((g) => (
          <section key={g.title}>
            <h2 className="font-display text-xl font-bold">{g.title}</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.list.map((l) => (
                <Link
                  key={l.id}
                  href={`/${lang}/lines/old/${encodeURIComponent(l.id)}`}
                  className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
                >
                  <OldLineBadge id={l.id} color={l.color} />
                  <span className="line-clamp-2 text-sm font-medium">{l.name}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
        <section>
          <h2 className="font-display text-xl font-bold">{bg ? "Извънградски линии" : "Village lines"}</h2>
          <p className="mt-1 text-sm text-muted">{bg ? "По разписанието от 2009 г." : "From the 2009 timetable."}</p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {VILLAGE_LINES.map((l) => (
              <details key={l.id} className="rounded-card border border-line bg-surface p-3 shadow-card">
                <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                  <OldLineBadge id={l.id} color="#5A6B78" />
                  <span className="flex-1 text-sm font-medium">{l.name}</span>
                  <span aria-hidden className="pr-1 text-muted">▾</span>
                </summary>
                <div className="mt-3 space-y-2 border-t border-line/60 pt-3 text-sm">
                  {l.rows.map(([k, v]) => (
                    <p key={k}>
                      <span className="text-muted">{k}: </span>
                      <span className="tabular-nums">{v}</span>
                    </p>
                  ))}
                  {!l.rows.length && <p className="text-muted">{bg ? "Разписанието не е запазено." : "No timetable survives."}</p>}
                </div>
              </details>
            ))}
          </div>
        </section>
      </div>
      <p className="mt-10 max-w-3xl text-xs text-muted">
        {bg
          ? "По данни на Бургасбус: GPS записи от 2012 г. и последните разписания от стария им сайт. Маршрутките 1, 2 и 2А и временните линии 13А и 109 липсват, защото за тях няма достатъчно данни."
          : "Based on Burgasbus data: GPS logs from 2012 and the last timetables from their former website. Minibus lines 1, 2 and 2А and the temporary lines 13А and 109 are missing because too little data survives."}
      </p>
    </div>
  );
}
