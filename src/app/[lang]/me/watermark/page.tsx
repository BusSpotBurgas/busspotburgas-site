import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WatermarkForm } from "@/components/Collect";
import { requireUser } from "@/lib/auth";
import { getWatermark } from "@/lib/collect";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false } };

export default async function WatermarkPage({ params }: PageProps<"/[lang]/me/watermark">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-lg animate-pulse px-4 py-8" />}>
      <Watermark lang={lang} />
    </Suspense>
  );
}

async function Watermark({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/me/watermark`);
  const [t, wm] = await Promise.all([getDictionary(lang), getWatermark(user.id).catch(() => ({ pos: "br" as const, size: "m" as const }))]);
  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 py-8">
      <Link href={`/${lang}/me`} className="text-sm font-semibold text-sea-600 hover:underline">← {t.me.title}</Link>
      <div>
        <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{t.collect.wmTitle}</h1>
        <p className="mt-2 text-muted">{t.collect.wmLead}</p>
      </div>
      <div className="rounded-card border border-line bg-surface p-5 shadow-card">
        <WatermarkForm initial={wm} name={user.profile.display_name ?? "spotter"} t={t.collect} />
      </div>
    </div>
  );
}
