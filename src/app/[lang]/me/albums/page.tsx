import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AlbumGrid } from "@/components/AlbumGrid";
import { AlbumAdmin, NewAlbum } from "@/components/Collect";
import { requireUser } from "@/lib/auth";
import { getAlbums } from "@/lib/collect";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false } };

export default async function MyAlbumsPage({ params }: PageProps<"/[lang]/me/albums">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-8" />}>
      <MyAlbums lang={lang} />
    </Suspense>
  );
}

async function MyAlbums({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/me/albums`);
  const [t, albums] = await Promise.all([getDictionary(lang), getAlbums(user.id)]);
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/me`} className="text-sm font-semibold text-sea-600 hover:underline">← {t.me.title}</Link>
      <div>
        <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{t.collect.myAlbumsTitle}</h1>
        <p className="mt-2 text-muted">{t.collect.albumsLead}</p>
      </div>
      <div className="max-w-lg">
        <NewAlbum t={t.collect} />
      </div>
      {albums.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">{t.collect.noAlbums}</p>
      ) : (
        <AlbumGrid albums={albums} lang={lang} countLabel={t.collect.photosCount} admin={(a) => <AlbumAdmin id={a.id} title={a.title} t={t.collect} />} />
      )}
    </div>
  );
}
