import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdMerger, type AdRow } from "@/components/AdminAds";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminAdsPage({ params }: PageProps<"/[lang]/admin/ads">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Ads lang={lang} />
    </Suspense>
  );
}

async function Ads({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/ads`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const db = await createSessionClient();
  const rows: { ad: string | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("photos").select("ad").not("ad", "is", null).range(from, from + 999);
    rows.push(...((data ?? []) as { ad: string | null }[]));
    if (!data || data.length < 1000) break;
  }
  const count = new Map<string, number>();
  for (const r of rows) if (r.ad) count.set(r.ad, (count.get(r.ad) ?? 0) + 1);
  const ads: AdRow[] = [...count.entries()].map(([ad, n]) => ({ ad, n })).sort((a, b) => a.ad.localeCompare(b.ad, "bg"));
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">📢 Реклами – обединяване</h1>
      <p className="text-muted">{ads.length} различни изписвания в {rows.length} снимки.</p>
      <AdMerger ads={ads} />
    </div>
  );
}
