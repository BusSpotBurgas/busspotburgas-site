import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminChallenges } from "@/components/AdminChallenges";
import { requireUser } from "@/lib/auth";
import { challengeText } from "@/lib/challenge-text";
import { getChallenges, sofiaToday } from "@/lib/challenges";
import { getFleet } from "@/lib/fleet";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminChallengesPage({ params }: PageProps<"/[lang]/admin/challenges">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Admin lang={lang} />
    </Suspense>
  );
}

async function Admin({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/challenges`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const [list, fleet] = await Promise.all([getChallenges(), getFleet()]);
  const models = new Map(fleet.models.map((m) => [m.id, m.name]));
  const today = sofiaToday();
  const c = t.challenges;
  const rows = list.map((x) => ({
    id: x.id,
    title: x.title,
    text: challengeText(x, c, models),
    points: x.points,
    starts_on: x.starts_on,
    ends_on: x.ends_on,
    state: today < x.starts_on ? c.upcoming : today > x.ends_on ? c.ended : c.active,
  }));
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">🎯 {c.title}</h1>
      <p className="text-muted">{c.adminLead}</p>
      <AdminChallenges rows={rows} models={fleet.models.map((m) => ({ id: m.id, name: m.name }))} t={c} />
    </div>
  );
}
