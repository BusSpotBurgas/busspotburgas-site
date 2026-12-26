import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ModelCompare, type ModelStat } from "@/components/ModelCompare";
import { allRows } from "@/lib/all-rows";
import { getCurrentUser } from "@/lib/auth";
import { ACTIVE_STATUSES, getFleet, type Silhouette } from "@/lib/fleet";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { hasSupabase } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[lang]/models">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).models.title };
}

const LENGTH: Record<Silhouette, string> = { "12m": "≈ 12 m", "18m": "≈ 18 m", "9m": "≈ 9 m", mini: "≈ 6–8 m", trolley: "≈ 12 m" };

/** Средни оценки по модел (от оценките на колите). */
async function getModelRatings() {
  "use cache";
  cacheLife("minutes");
  cacheTag("ratings");
  if (!hasSupabase) return new Map<string, ModelStat["rating"]>();
  // Само средните стойности по кола: кой каква оценка е дал не е публично
  type Row = { vehicle_id: number; votes: number; look: number; comfort: number; sound: number };
  const [data, vehicles] = await Promise.all([
    allRows<Row>((a, b) => createPublicClient().from("vehicle_rating_stats").select("vehicle_id,votes,look,comfort,sound").order("vehicle_id").range(a, b)),
    allRows<{ id: number; model_id: string }>((a, b) => createPublicClient().from("vehicles").select("id,model_id").order("id").range(a, b)),
  ]);
  const model = new Map(vehicles.map((v) => [v.id, v.model_id]));
  const acc = new Map<string, { look: number; comfort: number; sound: number; votes: number }>();
  for (const r of data) {
    const id = model.get(r.vehicle_id);
    if (!id) continue;
    const n = Number(r.votes);
    const a = acc.get(id) ?? { look: 0, comfort: 0, sound: 0, votes: 0 };
    a.look += Number(r.look) * n; a.comfort += Number(r.comfort) * n; a.sound += Number(r.sound) * n; a.votes += n;
    acc.set(id, a);
  }
  return new Map([...acc].map(([id, a]) => [id, { look: a.look / a.votes, comfort: a.comfort / a.votes, sound: a.sound / a.votes, votes: a.votes }]));
}

/** Сравнение на моделите – отворено за всички; оценките виждат само влезлите. */
export default async function ModelsPage({ params }: PageProps<"/[lang]/models">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:py-10">
      <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{t.models.title}</h1>
      <p className="text-muted">{t.models.lead}</p>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-card bg-surface" />}>
        <Inner lang={lang} />
      </Suspense>
    </div>
  );
}

async function Inner({ lang }: { lang: Locale }) {
  const [t, fleet, ratings, user] = await Promise.all([getDictionary(lang), getFleet(), getModelRatings(), getCurrentUser()]);
  const stats: ModelStat[] = fleet.models.map((m) => {
    const vs = fleet.vehicles.filter((v) => v.model_id === m.id);
    return {
      id: m.id,
      name: m.name,
      type: lang === "bg" ? m.type_bg : m.type_en,
      since: m.since,
      color: m.color,
      silhouette: m.silhouette,
      length: lang === "bg" ? LENGTH[m.silhouette].replace("m", "м") : LENGTH[m.silhouette],
      total: vs.length,
      active: vs.filter((v) => ACTIVE_STATUSES.includes(v.status)).length,
      photographed: vs.filter((v) => v.photos > 0).length,
      photos: vs.reduce((s, v) => s + v.photos, 0),
      rating: user ? (ratings.get(m.id) ?? null) : null,
    };
  });
  return <ModelCompare models={stats} t={t.models} />;
}
