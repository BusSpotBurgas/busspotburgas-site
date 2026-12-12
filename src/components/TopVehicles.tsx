import Link from "next/link";
import { getFleet } from "@/lib/fleet";
import { getTopVehicles, TOP_PERIODS, type TopPeriod } from "@/lib/photos";
import { publicPhotoUrl } from "@/lib/photo-shared";
import type { Dictionary } from "@/lib/i18n";

type T = Dictionary["top"];

const MEDALS = ["🥇", "🥈", "🥉"];

/** Класация „Най-снимани коли“ (седмица / месец / всички времена) – в „Класации“. */
export async function TopVehicles({ lang, t, period }: { lang: string; t: T; period: TopPeriod }) {
  const [rows, fleet] = await Promise.all([getTopVehicles(period), getFleet()]);
  const models = new Map(fleet.models.map((m) => [m.id, m]));
  const labels: Record<TopPeriod, string> = { week: t.week, month: t.month, all: t.all };
  return (
    <section id="top-buses" className="scroll-mt-20 space-y-4">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight">🚌 {t.title}</h2>
        <p className="mt-1 text-sm text-muted">{t.lead}</p>
      </div>
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {TOP_PERIODS.map((p) => (
          <Link
            key={p}
            href={`/${lang}/rankings?top=${p}#top-buses`}
            scroll={false}
            aria-current={p === period ? "page" : undefined}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium ${p === period ? "border-sea-500 bg-sea-500 text-white" : "border-line bg-surface hover:border-sea-300"}`}
          >
            {labels[p]}
          </Link>
        ))}
      </nav>
      {rows.length ? (
        <ol className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {rows.map((v, i) => {
            const m = models.get(v.model_id);
            return (
              <li key={v.fleet_number}>
                <Link href={`/${lang}/bus/${v.fleet_number}`} className="flex items-center gap-3 px-3 py-2.5 transition hover:bg-canvas sm:px-4">
                  <span className="num w-7 shrink-0 text-center text-lg font-bold text-muted">{MEDALS[i] ?? i + 1}</span>
                  <span className="h-10 w-16 shrink-0 overflow-hidden rounded-lg bg-sea-50">
                    {v.cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={publicPhotoUrl(v.cover, "thumb")} alt="" loading="lazy" className="size-full object-cover" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="num block text-lg font-bold leading-tight">{v.fleet_number}</span>
                    {m && (
                      <span className="flex items-center gap-1.5 truncate text-xs text-muted">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: m.color }} />
                        {m.name}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="num block text-lg font-bold text-sea-600">{v.photos}</span>
                    <span className="text-xs text-muted">{t.photos}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-card border border-line bg-surface p-4 text-sm text-muted">{t.empty}</p>
      )}
    </section>
  );
}

/** Малка карта на началната страница: най-сниманата кола тази седмица. */
export async function TopVehicleOfWeek({ lang, t }: { lang: string; t: T }) {
  const [top] = await getTopVehicles("week", 1);
  if (!top) return null;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <Link
        href={`/${lang}/rankings?top=week#top-buses`}
        className="flex items-center gap-4 rounded-card border border-line bg-surface p-3 shadow-card transition hover:border-sea-300 hover:shadow-lift sm:p-4"
      >
        <span className="h-16 w-28 shrink-0 overflow-hidden rounded-xl bg-sea-50">
          {top.cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={publicPhotoUrl(top.cover, "thumb")} alt="" loading="lazy" className="size-full object-cover" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-wider text-sea-500">🚌 {t.homeTitle}</span>
          <span className="num block text-2xl font-extrabold leading-tight">{top.fleet_number}</span>
          <span className="text-sm text-muted">
            <span className="num font-semibold text-ink">{top.photos}</span> {t.photos}
          </span>
        </span>
        <span className="hidden shrink-0 text-sm font-semibold text-sea-600 sm:block">{t.homeMore}</span>
      </Link>
    </section>
  );
}
