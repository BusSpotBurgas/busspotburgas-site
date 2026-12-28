import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminFind } from "@/components/AdminFind";
import { ViewAsButtons } from "@/components/ViewAs";
import { AdminAttention } from "@/components/AdminAttention";
import { MfaEnroll, MfaFactors } from "@/components/Mfa";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { isOwner } from "@/lib/owner";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminPage({ params }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Admin lang={lang} />
    </Suspense>
  );
}

// Ролята се проверява тук, на сървъра. В базата всяко админ действие изисква и роля, и вход с код (RLS).
async function Admin({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin`); // при включена 2FA → първо код
  const t = await getDictionary(lang);
  const tt = { auth: t.auth, errors: t.errors, admin: t.admin };

  if (user.profile.role !== "admin") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }

  if (user.aal !== "aal2") {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <h1 className="font-display text-2xl font-extrabold">{t.admin.enrollTitle}</h1>
        <p className="mt-2 mb-6 text-sm text-muted">{t.admin.enrollLead}</p>
        <div className="rounded-card border border-line bg-surface p-5 shadow-card">
          <MfaEnroll t={tt} friendlyName="admin" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="font-display text-3xl font-extrabold">🛡 {t.admin.title}</h1>
      <AdminFind lang={lang} t={{ holders: t.adminHolders, status: t.status }} />
      <Suspense fallback={<div className="h-32 animate-pulse rounded-card bg-surface" />}>
        <AdminAttention lang={lang} userId={user.id} />
      </Suspense>
      <ViewAsButtons lang={lang} />
      <Link href={`/${lang}/admin/trash`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">🗑 {lang === "bg" ? "Кошче за снимки" : "Photo trash"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/notices`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">📣 {lang === "bg" ? "Съобщения за сайта (обновяване, новини)" : "Site notices"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/today`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">📊 {lang === "bg" ? "Странни неща днес (обходи, аварии, реклами)" : "Unusual today"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/vehicle-reports`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">⚠️ {lang === "bg" ? "Сигнали за грешни данни" : "Wrong data reports"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/ratings`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">👁 {lang === "bg" ? "Кой е оценил: искания" : "Who rated: requests"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/tasks`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">🗂 {lang === "bg" ? "Задачи на админите" : "Admin tasks"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/queue`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">📥 {t.queue.title}</span>
        <span className="font-semibold text-sea-600">{t.queue.open} →</span>
      </Link>
      <Link href={`/${lang}/admin/fleet`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">🚌 {t.nav.fleet}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/challenges`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">🎯 {t.challenges.title}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/ideas`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">💡 {t.ideas.adminTitle}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/messages`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">💬 {t.threads.adminTitle}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/news`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">📢 {t.adminNews.title}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/polls`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">📊 {lang === "bg" ? "Анкети" : "Polls"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/shop`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">🛍 {lang === "bg" ? "Магазин: монети, подаръци, статистика" : "Shop: coins, gifts, statistics"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/ads`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">📢 {lang === "bg" ? "Реклами – обединяване на изписвания" : "Merge advert spellings"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/places`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">🧹 {lang === "bg" ? "Места – обединяване на изписвания" : "Merge place spellings"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/check`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">🩺 {lang === "bg" ? "Проверка на колите и снимките" : "Vehicle & photo check"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/log`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">📜 {lang === "bg" ? "Дневник на админите" : "Admin log"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/stats`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">📊 {t.adminStats.title}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/usage`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">📱 {lang === "bg" ? "Карта и приложение" : "Map and app use"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/errors`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">🧯 {lang === "bg" ? "Какво се чупи" : "What breaks"}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/roles`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">🎭 {t.roles.title}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <Link href={`/${lang}/admin/users`} className="flex items-center justify-between rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-sea-300">
        <span className="font-display text-lg font-bold">👥 {t.adminUsers.title}</span>
        <span className="font-semibold text-sea-600">→</span>
      </Link>
      <section className="rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 className="mb-3 font-display text-lg font-bold">{t.admin.factors}</h2>
        <MfaFactors t={tt} canAdd={isOwner(user.id)} />
      </section>
    </div>
  );
}
