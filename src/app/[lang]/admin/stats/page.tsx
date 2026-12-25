import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { allRows } from "@/lib/all-rows";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { laterOf } from "@/lib/seen";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Датата преди n дни (ISO) – извън компонента, за да е чист рендерът. */
function daysAgo(n: number) {
  return new Date(Date.now() - n * 864e5).toISOString();
}

export default async function AdminStatsPage({ params }: PageProps<"/[lang]/admin/stats">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-8" />}>
      <Stats lang={lang} />
    </Suspense>
  );
}

const DAYS = 30;

/** Брой по ден за последните 30 дни (по софийско време). */
function perDay(dates: string[]) {
  const key = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" });
  const days: { day: string; n: number }[] = [];
  for (let i = DAYS - 1; i >= 0; i--) days.push({ day: key(new Date(Date.now() - i * 864e5)), n: 0 });
  const idx = new Map(days.map((d, i) => [d.day, i]));
  for (const s of dates) {
    const i = idx.get(key(new Date(s)));
    if (i !== undefined) days[i].n++;
  }
  return days;
}

function Bars({ data, color, lang }: { data: { day: string; n: number }[]; color: string; lang: string }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  const fmt = (d: string) => new Date(d).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", { day: "numeric", month: "numeric" });
  return (
    <div>
      <div className="flex h-36 items-end gap-[3px]">
        {data.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 items-end" title={`${fmt(d.day)}: ${d.n}`}>
            <div className="w-full rounded-t-sm transition group-hover:opacity-80" style={{ height: `${(d.n / max) * 100}%`, minHeight: d.n ? 3 : 1, background: d.n ? color : "var(--color-line)" }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>{fmt(data[0].day)}</span>
        <span>{fmt(data[data.length - 1].day)}</span>
      </div>
    </div>
  );
}

// Ролята и входът с код се проверяват тук, на сървъра. Секретният ключ се ползва САМО след проверката.
async function Stats({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/stats`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const s = t.adminStats;
  const db = createAdminClient();
  const since = daysAgo(DAYS);
  const [auth, ph, comments, likes, points, profiles] = await Promise.all([
    db.auth.admin.listUsers({ perPage: 1000 }),
    allRows<{ status: string; created_at: string }>((a, b) => db.from("photos").select("status,created_at").order("id").range(a, b)),
    db.from("photo_comments").select("id", { count: "exact" }).limit(1),
    db.from("photo_likes").select("photo_id", { count: "exact" }).limit(1),
    db.from("user_points").select("user_id,total,month_total").order("month_total", { ascending: false }).limit(5),
    db.from("profiles").select("id,display_name,last_seen_at"),
  ]);
  const users = auth.data?.users ?? [];
  const names = new Map((profiles.data ?? []).map((p) => [p.id as string, (p.display_name as string | null) ?? "—"]));
  const top = ((points.data ?? []) as { user_id: string; total: number; month_total: number }[]).filter((p) => p.month_total > 0);
  const newUsers = users.filter((u) => u.created_at >= since).length;
  // „Активен“ = бил е в сайта, а не си е писал паролата (сайтът го помни с месеци)
  const seen = new Map((profiles.data ?? []).map((p) => [p.id as string, p.last_seen_at as string | null]));
  const week = daysAgo(7);
  const active7 = users.filter((u) => laterOf(laterOf(seen.get(u.id), u.last_sign_in_at), week) !== week).length;

  const cards = [
    { v: users.length, l: s.users },
    { v: newUsers, l: s.newUsers },
    { v: active7, l: s.active7 },
    { v: ph.filter((p) => p.status === "approved").length, l: s.approved },
    { v: ph.filter((p) => p.status === "pending").length, l: s.pending },
    { v: comments.count ?? 0, l: s.comments },
    { v: likes.count ?? 0, l: s.likes },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">📊 {s.title}</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((c) => (
          <div key={c.l} className="rounded-card border border-line bg-surface p-4 text-center shadow-card">
            <p className="num text-3xl font-extrabold">{c.v}</p>
            <p className="text-xs text-muted">{c.l}</p>
          </div>
        ))}
      </div>

      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <h2 className="mb-3 font-display text-lg font-bold">{s.regs}</h2>
        <Bars data={perDay(users.map((u) => u.created_at))} color="#0B6FA4" lang={lang} />
      </section>

      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <h2 className="mb-3 font-display text-lg font-bold">{s.uploads}</h2>
        <Bars data={perDay(ph.map((p) => p.created_at))} color="#E58A1F" lang={lang} />
      </section>

      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <h2 className="mb-3 font-display text-lg font-bold">{s.top}</h2>
        {top.length === 0 ? (
          <p className="text-sm text-muted">{s.noTop}</p>
        ) : (
          <ol className="space-y-1.5">
            {top.map((p, i) => (
              <li key={p.user_id} className="flex items-center justify-between gap-2 border-b border-line py-1 last:border-0">
                <Link href={`/${lang}/spotter/${p.user_id}`} className="font-semibold hover:underline">
                  {i + 1}. {names.get(p.user_id)}
                </Link>
                <span className="num text-sm">
                  <b>{p.month_total}</b> <span className="text-muted">/ {p.total}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
