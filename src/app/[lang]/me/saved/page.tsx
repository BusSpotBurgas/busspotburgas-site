import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PhotoCard } from "@/components/PhotoCard";
import { requireUser } from "@/lib/auth";
import { getSavedPhotos } from "@/lib/collect";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false } };

export default async function SavedPage({ params }: PageProps<"/[lang]/me/saved">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-8" />}>
      <Saved lang={lang} />
    </Suspense>
  );
}

async function Saved({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/me/saved`);
  const [t, photos] = await Promise.all([getDictionary(lang), getSavedPhotos(user.id).catch(() => [])]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link href={`/${lang}/me`} className="text-sm font-semibold text-sea-600 hover:underline">← {t.me.title}</Link>
      <h1 className="mt-2 font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{t.collect.savedTitle}</h1>
      <p className="mt-2 text-muted">{t.collect.savedLead}</p>
      {photos.length === 0 ? (
        <p className="mt-6 rounded-card border border-line bg-surface p-6 text-center text-muted">{t.collect.savedEmpty}</p>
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
