import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PlaceMerger } from "@/components/AdminPlaces";
import { allRows } from "@/lib/all-rows";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { PLACE_NAMES, STREET_NAMES, getStops, placeGroups } from "@/lib/photo-map";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminPlacesPage({ params }: PageProps<"/[lang]/admin/places">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Places lang={lang} />
    </Suspense>
  );
}

async function Places({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/places`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  const db = await createSessionClient();
  const [photos, stops] = await Promise.all([allRows<{ place: string }>((a, b) => db.from("photos").select("place").order("id").range(a, b)), getStops()]);
  const count = new Map<string, number>();
  for (const p of photos) if (p.place) count.set(p.place, (count.get(p.place) ?? 0) + 1);
  const rows = [...count].map(([place, n]) => ({ place, n })).sort((a, b) => a.place.localeCompare(b.place, "bg"));
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">← {t.admin.title}</Link>
      <h1 className="font-display text-3xl font-extrabold">🧹 Подреди местата</h1>
      <p className="text-muted">{rows.length} различни изписвания в {photos.length} снимки.</p>
      <PlaceMerger groups={placeGroups(rows, stops)} rows={rows} names={[...new Set([...stops.map((s) => s.name), ...STREET_NAMES, ...PLACE_NAMES])]} />
    </div>
  );
}
