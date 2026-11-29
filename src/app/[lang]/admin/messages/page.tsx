import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/ProfileForm";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { getThreads } from "@/lib/threads";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Всички разговори със спотъри (непрочетените – най-отгоре). */
export default async function AdminMessagesPage({ params }: PageProps<"/[lang]/admin/messages">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <List lang={lang} />
    </Suspense>
  );
}

async function List({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/messages`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const threads = await getThreads();
  const when = (s: string) => new Date(s).toLocaleString(lang === "bg" ? "bg-BG" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Sofia" });
  const s = t.threads;
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">← {t.admin.title}</Link>
      <h1 className="font-display text-3xl font-extrabold">💬 {s.adminTitle}</h1>
      <p className="text-muted">{s.adminLead}</p>
      {threads.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">{s.none}</p>
      ) : (
        <ul className="space-y-2">
          {threads.map((th) => (
            <li key={th.user_id}>
              <Link href={`/${lang}/admin/messages/${th.user_id}`} className={`flex items-center gap-3 rounded-card border bg-surface p-3 shadow-card transition hover:border-sea-300 ${th.unread ? "border-sea-400" : "border-line"}`}>
                <Avatar url={th.avatar} name={th.name} size="size-11 text-base" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-semibold">
                    {th.name}
                    {th.unread > 0 && <span className="rounded-full bg-scrapped px-2 text-[11px] font-bold text-white">{th.unread}</span>}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {th.last.from_admin ? `${s.ui.you}: ` : ""}
                    {th.last.body}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted">{when(th.last.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
