import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NoticeButtons, NoticeForm } from "@/components/AdminNotices";
import type { Notice } from "@/components/SiteNotices";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminNoticesPage({ params }: PageProps<"/[lang]/admin/notices">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Notices lang={lang} />
    </Suspense>
  );
}

const KIND = { maintenance: "🛠 Обновяване", info: "📢 Съобщение", popup: "✨ Прозорец", closed: "🔒 Затворен сайт" } as const;
const fmtTime = (iso: string) => new Date(iso).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function Notices({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/notices`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const db = await createSessionClient();
  const { data } = await db.from("site_notices").select("id,kind,title,body,link_url,link_label,starts_at,ends_at,block_uploads").order("starts_at", { ascending: false }).limit(30);
  const rows = (data ?? []) as Notice[];
  const now = new Date(new Date().toISOString()).getTime();
  const state = (n: Notice) => (new Date(n.ends_at).getTime() <= now ? "past" : new Date(n.starts_at).getTime() > now ? "soon" : "live");
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">📣 Съобщения за сайта</h1>
      <p className="text-muted">
        Пусни съобщение, което излиза при всички в сайта – и при тези, които вече са вътре (до минута). Спира само, когато мине времето.
      </p>
      <NoticeForm />
      <section className="space-y-2">
        <h2 className="font-display text-lg font-bold">Пуснати съобщения</h2>
        {rows.length === 0 ? (
          <p className="rounded-card border border-line bg-surface p-5 text-center text-sm text-muted">Още няма.</p>
        ) : (
          <ul className="space-y-2">
            {rows.map((n) => {
              const s = state(n);
              return (
                <li key={n.id} className={`rounded-card border bg-surface p-4 shadow-card ${s === "live" ? "border-run" : s === "soon" ? "border-amber-300" : "border-line opacity-70"}`}>
                  <p className="text-xs text-muted">
                    <b className={s === "live" ? "text-run" : s === "soon" ? "text-amber-700" : ""}>{s === "live" ? "🟢 Излиза сега" : s === "soon" ? "⏳ Предстои" : "Приключило"}</b> · {KIND[n.kind]} · {fmtTime(n.starts_at)} → {fmtTime(n.ends_at)}
                    {n.block_uploads && n.kind !== "closed" && " · 🚫 спира качването"}
                  </p>
                  <p className="font-semibold">{n.title}</p>
                  {n.body && <p className="text-sm">{n.body}</p>}
                  {n.link_url && <p className="text-xs text-sea-600">🔗 {n.link_label || "Виж"} → {n.link_url}</p>}
                  <div className="mt-1">
                    <NoticeButtons id={n.id} active={s !== "past"} closed={n.kind === "closed" ? s : undefined} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
