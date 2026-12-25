import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PhotoMap } from "@/components/PhotoMap";
import { getCurrentUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Dictionary } from "@/lib/i18n";
import { getPhotoMap, type Unplaced } from "@/lib/photo-map";
import { photosBase } from "@/lib/photo-shared";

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
      <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{t.map.title}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t.map.lead}</p>
      <div className="mt-6">
        <PhotoMap markers={data.markers} lang={lang} thumbBase={photosBase} photosLabel={t.map.photos} />
      </div>
      {data.markers.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t.map.empty}</p>
      ) : data.unmatched > 0 ? (
        <p className="mt-4 text-sm text-muted">{t.map.unmatched.replace("{n}", String(data.unmatched))}</p>
      ) : null}
      {data.unplaced.length > 0 && (
        <Suspense>
          <AdminUnplaced items={data.unplaced} lang={lang} t={t.map} />
        </Suspense>
      )}
    </div>
  );
}

/** За админа: снимките, чието място картата не познава – с връзка към редакцията им. */
async function AdminUnplaced({ items, lang, t }: { items: Unplaced[]; lang: string; t: Dictionary["map"] }) {
  const user = await getCurrentUser();
  if (user?.profile.role !== "admin") return null;
  return (
    <section className="mt-6 rounded-card border border-line bg-surface p-4 shadow-card">
      <h2 className="font-display text-lg font-bold">📍 {t.unplacedTitle}</h2>
      <p className="mt-1 text-sm text-muted">{t.unplacedHint}</p>
      <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {items.map((p) => (
          <li key={p.id}>
            <Link href={`/${lang}/photo/${p.id}`} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:border-sea-300">
              <span className="num font-bold">{p.fleet}</span>
              <span className="truncate text-muted">{p.place || "—"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
