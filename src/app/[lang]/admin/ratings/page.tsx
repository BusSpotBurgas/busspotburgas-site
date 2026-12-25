import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DecideRating } from "@/components/RatingAccess";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export type AskRow = {
  id: number; status: string; is_holder: boolean; minutes: number | null; expires_at: string | null; created_at: string; decided_at: string | null;
  vehicles: { fleet_number: string } | null; asker: { display_name: string | null } | null; agreed: { display_name: string | null } | null;
};

export default async function RatingRequestsPage({ params }: PageProps<"/[lang]/admin/ratings">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <List lang={lang} />
    </Suspense>
  );
}

async function List({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/ratings`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  const db = await createSessionClient();
  const { data, error } = await db
    .from("rating_requests")
    .select("id,status,is_holder,minutes,expires_at,created_at,decided_at,vehicles(fleet_number),asker:user_id(display_name),agreed:agreed_by(display_name)")
    .order("id", { ascending: false })
    .limit(200);
  if (error) console.error("rating_requests", error.message);
  return <RatingRequests lang={lang} title={t.admin.title} rows={(data ?? []) as unknown as AskRow[]} now={new Date().toISOString()} failed={Boolean(error)} />;
}

function RatingRequests({ lang, title, rows, now, failed }: { lang: string; title: string; rows: AskRow[]; now: string; failed: boolean }) {
  const when = (iso: string) => new Date(iso).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const waiting = rows.filter((r) => r.status === "open" || r.status === "holder").sort((a, b) => Number(a.status === "holder") - Number(b.status === "holder"));
  const active = rows.filter((r) => r.status === "granted" && (!r.expires_at || r.expires_at > now));
  const old = rows.filter((r) => !waiting.includes(r) && !active.includes(r)).slice(0, 30);
  const Bus = ({ r }: { r: AskRow }) => <Link href={`/${lang}/bus/${r.vehicles?.fleet_number ?? ""}#ratings`} className="num font-bold text-sea-600 hover:underline">{r.vehicles?.fleet_number}</Link>;
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">← {title}</Link>
      <h1 className="font-display text-3xl font-extrabold">👁 Кой е оценил</h1>
      <p className="text-muted">Спотъри искат да видят кой е оценил дадена кола. Минутите тръгват, когато човекът отвори списъка.</p>
      {failed && <p className="rounded-card border border-line bg-surface p-5 text-sm">Исканията не се заредиха. Презареди страницата.</p>}
      {!failed && waiting.length === 0 && <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">Няма чакащи искания.</p>}
      <ul className="space-y-3">
        {waiting.map((r) => (
          <li key={r.id} className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
            <div>
              <p className="break-words"><b>{r.asker?.display_name ?? "—"}</b> иска да види кой е оценил <Bus r={r} /></p>
              <p className="text-sm text-muted">
                {r.is_holder ? "Титуляр на тази кола" : r.agreed ? `Не е титуляр. Титулярят (${r.agreed.display_name ?? ""}) дава съгласие.` : r.status === "holder" ? "Не е титуляр. Чака отговор от титуляря, но може да решиш и ти." : "Не е титуляр на тази кола"} · {when(r.created_at)}
              </p>
            </div>
            <DecideRating id={r.id} fleet={r.vehicles?.fleet_number ?? ""} />
          </li>
        ))}
      </ul>
      {active.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">Имат достъп сега</h2>
          <ul className="divide-y divide-line rounded-card border border-line bg-surface px-4 shadow-card">
            {active.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span className="min-w-0 break-words"><b>{r.asker?.display_name ?? "—"}</b> · <Bus r={r} /> · {r.minutes === null ? "завинаги" : r.expires_at ? `до ${when(r.expires_at)}` : `${r.minutes} мин, още не е отворил/а`}</span>
                <DecideRating id={r.id} fleet={r.vehicles?.fleet_number ?? ""} granted />
              </li>
            ))}
          </ul>
        </section>
      )}
      {old.length > 0 && (
        <details>
          <summary className="cursor-pointer font-display text-lg font-bold">Приключени ({old.length})</summary>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {old.map((r) => (
              <li key={r.id} className="break-words">{r.asker?.display_name ?? "—"} · {r.vehicles?.fleet_number} · {r.status === "refused" ? "отказано" : `${r.minutes} мин, изтече`} · {when(r.decided_at ?? r.created_at)}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
