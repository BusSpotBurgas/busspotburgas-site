import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpotterDirectory } from "@/components/SpotterDirectory";
import { getFleet } from "@/lib/fleet";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { getSpotterDirectory } from "@/lib/spotters";

export async function generateMetadata({ params }: PageProps<"/[lang]/spotters">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).spotters.title };
}

/** Всички спотъри и техните титуляри. */
export default async function SpottersPage({ params }: PageProps<"/[lang]/spotters">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, spotters, fleet] = await Promise.all([getDictionary(lang), getSpotterDirectory(), getFleet()]);
  const s = t.spotters;
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:py-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">👥 {s.title}</h1>
      <p className="text-muted">{s.lead}</p>
      <SpotterDirectory
        spotters={spotters}
        models={Object.fromEntries(fleet.models.map((m) => [m.id, m.name]))}
        ranks={t.ranks}
        lang={lang}
        t={{ ...s, admin: t.adminUsers.admin }}
      />
    </div>
  );
}
