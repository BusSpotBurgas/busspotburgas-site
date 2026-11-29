import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PhotoMap } from "@/components/PhotoMap";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { getPhotoMap } from "@/lib/photo-map";
import { supabaseUrl } from "@/lib/supabase/env";

export async function generateMetadata({ params }: PageProps<"/[lang]/map">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).map.title };
}

/** Карта на снимките – точка за всяка спирка, където са снимани автобуси. */
export default async function MapPage({ params }: PageProps<"/[lang]/map">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, data] = await Promise.all([getDictionary(lang), getPhotoMap()]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">🗺️ {t.map.title}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t.map.lead}</p>
      <div className="mt-6">
        <PhotoMap markers={data.markers} lang={lang} thumbBase={`${supabaseUrl}/storage/v1/object/public/photos-public`} photosLabel={t.map.photos} />
      </div>
      {data.markers.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t.map.empty}</p>
      ) : data.unmatched > 0 ? (
        <p className="mt-4 text-sm text-muted">{t.map.unmatched.replace("{n}", String(data.unmatched))}</p>
      ) : null}
    </div>
  );
}
