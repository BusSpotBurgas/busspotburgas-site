import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cacheLife, cacheTag } from "next/cache";
import { PhotoCard } from "@/components/PhotoCard";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { PHOTO_COLS, type PhotoRow } from "@/lib/photo-shared";
import { hasSupabase } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[lang]/best">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "The best shots" : "Най-добрите кадри" };
}

/** Снимките с 🌟 „Специален кадър“, най-новите първи */
async function getSpecial(): Promise<PhotoRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos");
  if (!hasSupabase) return [];
  const { data } = await createPublicClient()
    .from("photos")
    .select(PHOTO_COLS)
    .eq("status", "approved")
    .contains("bonuses", ["special"])
    .order("created_at", { ascending: false })
    .limit(120);
  return (data ?? []) as unknown as PhotoRow[];
}

export default async function BestPage({ params }: PageProps<"/[lang]/best">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, photos] = await Promise.all([getDictionary(lang), getSpecial()]);
  const bg = lang !== "en";
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div className="rounded-card bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 p-6 text-white shadow-card">
        <h1 className="font-display text-3xl font-extrabold">🌟 {bg ? "Най-добрите кадри" : "The best shots"}</h1>
        <p className="mt-1 max-w-2xl text-white/90">
          {bg
            ? "Снимките, които админите отбелязаха като „Специален кадър“. Всяка носи на автора си +25 бонус точки."
            : "Photos the admins marked as a “Special shot”. Each one gives its author +25 bonus points."}
        </p>
      </div>
      {photos.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-8 text-center text-muted">
          {bg ? "Още няма специални кадри. Може твоят да е първият! 📸" : "No special shots yet. Yours could be the first! 📸"}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((p) => (
            <PhotoCard key={p.id} p={p} lang={lang} former={t.photo.formerSpotter} />
          ))}
        </div>
      )}
    </div>
  );
}
