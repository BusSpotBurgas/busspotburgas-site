import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Games } from "@/components/Games";
import { MembersOnly } from "@/components/MembersOnly";
import { getCurrentUser } from "@/lib/auth";
import { getFleet } from "@/lib/fleet";
import { getDuelTop, getGamePhotos, weekStart } from "@/lib/games";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { supabaseUrl } from "@/lib/supabase/env";

export async function generateMetadata({ params }: PageProps<"/[lang]/games">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).games.title };
}

/** Игри със снимките: „Кой модел е това?“, „Отгатни номера“ и „Дуел на снимки“. */
export default async function GamesPage({ params }: PageProps<"/[lang]/games">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:py-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">🎮 {t.games.title}</h1>
      <p className="text-muted">{t.games.lead}</p>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-card bg-surface" />}>
        <MembersOnly lang={lang} t={t} next={`/${lang}/games`} show="card" cardTitle={t.games.guestTitle} cardLead={t.games.guestLead}>
          <Inner lang={lang} />
        </MembersOnly>
      </Suspense>
    </div>
  );
}

async function Inner({ lang }: { lang: Locale }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const since = weekStart().toISOString();
  const [t, photos, fleet, week, all] = await Promise.all([
    getDictionary(lang),
    getGamePhotos(),
    getFleet(),
    getDuelTop(since),
    getDuelTop("2020-01-01T00:00:00.000Z"),
  ]);
  return (
    <Games
      photos={photos}
      models={fleet.models.map((m) => ({ id: m.id, name: m.name }))}
      uid={user.id}
      base={`${supabaseUrl}/storage/v1/object/public/photos-public`}
      lang={lang}
      top={{ week, all }}
      t={t.games}
    />
  );
}
