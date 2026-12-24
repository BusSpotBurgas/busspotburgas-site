import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/Collect";
import { requireUser } from "@/lib/auth";
import { getMyCollection } from "@/lib/collection";
import { getFleet } from "@/lib/fleet";
import { fmt } from "@/lib/fmt";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { publicPhotoUrl } from "@/lib/photo-shared";

export const metadata: Metadata = { robots: { index: false } };

export default async function CollectionPage({ params }: PageProps<"/[lang]/me/collection">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-8" />}>
      <Collection lang={lang} />
    </Suspense>
  );
}

async function Collection({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/me/collection`);
  const [t, items, fleet] = await Promise.all([getDictionary(lang), getMyCollection(user.id), getFleet()]);
  const models = new Map(fleet.models.map((m) => [m.id, m]));
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link href={`/${lang}/me`} className="text-sm font-semibold text-sea-600 hover:underline print:hidden">← {t.me.title}</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{t.collect.collectionTitle}</h1>
          <p className="mt-1 text-muted">
            {user.profile.display_name} · <b className="num text-ink">{fmt(t.collect.collectionCount, { n: items.length })}</b>
          </p>
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap gap-2 print:hidden">
            {/* сваляне на картинка (не страница) */}
            <a href="/api/collection-image" download className="rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white hover:bg-sea-600">
              {t.collect.collectionImage}
            </a>
            <PrintButton label={t.collect.collectionPdf} />
          </div>
        )}
      </div>
      <p className="mt-2 text-sm text-muted print:hidden">{t.collect.collectionLead}</p>
      {items.length === 0 ? (
        <p className="mt-6 rounded-card border border-line bg-surface p-6 text-center text-muted">{t.collect.collectionEmpty}</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 print:grid-cols-5 print:gap-2">
          {items.map((v) => {
            const m = models.get(v.model);
            return (
              <li key={v.fleet} className="overflow-hidden rounded-xl border border-line bg-surface shadow-card print:break-inside-avoid print:shadow-none">
                <Link href={`/${lang}/bus/${v.fleet}`} className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={publicPhotoUrl(v.photo, "thumb")} alt="" loading="lazy" className="aspect-video w-full object-cover" />
                  <span className="flex items-baseline justify-between gap-1 px-2.5 py-1.5">
                    <span className="num text-lg font-bold">{v.fleet}</span>
                    <span className="text-xs text-muted">📷 {v.count}</span>
                  </span>
                  {m && <span className="block truncate px-2.5 pb-2 text-[11px] text-muted">{m.name}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
