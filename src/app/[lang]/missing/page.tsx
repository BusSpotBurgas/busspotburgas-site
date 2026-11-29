import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BusSilhouette } from "@/components/BusSilhouette";
import { ACTIVE_STATUSES, getFleet } from "@/lib/fleet";
import { getDictionary, hasLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/missing">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).missing.title };
}

/** Активните коли, които още нямат нито една снимка – за първата има +20 точки. */
export default async function MissingPage({ params }: PageProps<"/[lang]/missing">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, fleet] = await Promise.all([getDictionary(lang), getFleet()]);
  const missing = fleet.vehicles.filter((v) => v.photos === 0 && ACTIVE_STATUSES.includes(v.status));
  const groups = fleet.models.map((m) => ({ m, list: missing.filter((v) => v.model_id === m.id) })).filter((g) => g.list.length);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">📷 {t.missing.title}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t.missing.lead}</p>
      <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-sand px-4 py-1.5 text-sm font-semibold">
        {missing.length} / {fleet.vehicles.filter((v) => ACTIVE_STATUSES.includes(v.status)).length} {t.missing.count}
      </p>
      {groups.length === 0 ? (
        <p className="mt-8 rounded-card border border-line bg-surface p-6 text-center text-lg">🎉 {t.missing.none}</p>
      ) : (
        <div className="mt-8 space-y-8">
          {groups.map(({ m, list }) => (
            <section key={m.id}>
              <h2 className="flex items-center gap-3 font-display text-xl font-bold">
                <span className="grid h-10 w-16 place-items-center rounded-lg" style={{ background: `${m.color}1a` }}>
                  <BusSilhouette kind={m.silhouette} color={m.color} className="w-14" />
                </span>
                {m.name} <span className="text-base font-semibold text-muted">· {list.length}</span>
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {list.map((v) => (
                  <Link
                    key={v.fleet_number}
                    href={`/${lang}/upload?bus=${v.fleet_number}`}
                    className="num rounded-xl border border-line bg-surface px-3 py-2 font-bold shadow-card transition hover:-translate-y-0.5 hover:border-sea-300"
                    title={t.missing.upload}
                  >
                    {v.fleet_number}
                    <span className="ml-1.5 text-xs font-semibold text-sea-600">+20</span>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
