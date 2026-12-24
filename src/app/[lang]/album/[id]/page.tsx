import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PhotoCard } from "@/components/PhotoCard";
import { getAlbum } from "@/lib/collect";
import { fmt } from "@/lib/fmt";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false } };

export default async function AlbumPage({ params }: PageProps<"/[lang]/album/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-8" />}>
      <AlbumView params={params} />
    </Suspense>
  );
}

async function AlbumView({ params }: { params: PageProps<"/[lang]/album/[id]">["params"] }) {
  const { lang, id } = await params;
  if (!hasLocale(lang) || !/^\d{1,12}$/.test(id)) notFound();
  const [t, data] = await Promise.all([getDictionary(lang as Locale), getAlbum(Number(id))]);
  if (!data) notFound();
  const { album, photos } = data;
  const name = album.profiles?.display_name ?? t.photo.formerSpotter;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link href={`/${lang}/spotter/${album.user_id}`} className="text-sm font-semibold text-sea-600 hover:underline">← {fmt(t.collect.albumBy, { name })}</Link>
      <h1 className="mt-2 font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{album.title}</h1>
      <p className="mt-1 text-sm text-muted">{fmt(t.collect.photosCount, { n: photos.length })}</p>
      {photos.length === 0 ? (
        <p className="mt-6 rounded-card border border-line bg-surface p-6 text-center text-muted">{t.collect.albumEmpty}</p>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {photos.map((p) => (
            <PhotoCard key={p.id} p={p} lang={lang} former={t.photo.formerSpotter} />
          ))}
        </div>
      )}
    </div>
  );
}
