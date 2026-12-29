import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminNews, CancelNews } from "@/components/AdminNews";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminNewsPage({ params, searchParams }: PageProps<"/[lang]/admin/news">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <News lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

async function News({ lang, searchParams }: { lang: Locale; searchParams: PageProps<"/[lang]/admin/news">["searchParams"] }) {
  const sp = await searchParams;
  const preTo = typeof sp.to === "string" && /^[0-9a-f-]{36}$/i.test(sp.to) ? sp.to : "";
  const user = await requireUser(lang, `/${lang}/admin/news`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const db = await createSessionClient();
  const { data: people } = await db.from("profiles").select("id,display_name").order("display_name").limit(2000);
  const users = (people ?? []).filter((p) => p.id !== user.id).map((p) => ({ id: p.id as string, name: (p.display_name as string | null) ?? "spotter" }));
  // Изпратените новини с бройка колко души са ги видели (без имена)
  const { data: past } = (await db.rpc("admin_news_stats")) as { data: { text: string; sent_at: string; total: number; seen: number }[] | null };
  const { data: waiting } = await db.from("scheduled_news").select("id,text,send_at,email").eq("status", "waiting").order("send_at").limit(50);
  const n = t.adminNews;
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">📢 {n.title}</h1>
      <p className="text-muted">{n.lead}</p>
      <AdminNews
        today={new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" })}
        initialTo={users.some((u) => u.id === preTo) ? preTo : ""}
        users={users}
        t={{ placeholder: n.placeholder, send: n.send, confirm: n.confirm, confirmOne: n.confirmOne, sent: n.sent, sentOne: n.sentOne, error: t.errors.generic, preview: n.preview, to: n.to, everyone: n.everyone, filter: n.filter }}
      />
      {waiting && waiting.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Насрочени</h2>
          <ul className="space-y-2">
            {waiting.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-3 text-sm shadow-card">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">📅 {new Date(w.send_at as string).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", dateStyle: "medium", timeStyle: "short" })}{w.email ? " · ✉️ и на имейл" : ""}</p>
                  <p className="mt-1 break-words">{w.text as string}</p>
                </div>
                <CancelNews id={w.id as number} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {past && past.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">{n.past}</h2>
          <p className="text-sm text-muted">{lang === "bg" ? "„Видели“ са тези, които са отворили известията си в сайта след новината." : "“Seen” counts people who opened their notifications on the site afterwards."}</p>
          <ul className="space-y-2">
            {past.map((p) => (
              <li key={p.sent_at + p.text} className="rounded-card border border-line bg-surface p-3 text-sm shadow-card">
                <p className="text-xs text-muted">{new Date(p.sent_at).toLocaleString(lang === "bg" ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia" })}</p>
                <p className="mt-1">📢 {p.text}</p>
                <p className="mt-2 text-xs font-semibold text-muted">
                  👀 {lang === "bg" ? `Видели са я ${p.seen} от ${p.total}` : `Seen by ${p.seen} of ${p.total}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
