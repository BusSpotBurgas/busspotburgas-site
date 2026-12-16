import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ResolveReport } from "@/components/VehicleReport";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const FIELD: Record<string, string> = { model: "Модел", year: "Година", reg: "Рег. номер", garage: "Гараж", status: "Статус", since: "В движение от", tech: "Технически данни", other: "Друго" };

export default async function VehicleReportsPage({ params }: PageProps<"/[lang]/admin/vehicle-reports">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <List lang={lang} />
    </Suspense>
  );
}

async function List({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/vehicle-reports`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const db = await createSessionClient();
  const { data } = await db
    .from("vehicle_reports")
    .select("id,field,text,status,admin_note,created_at,vehicles(fleet_number),profiles:user_id(display_name)")
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as unknown as { id: number; field: string; text: string; status: string; admin_note: string | null; created_at: string; vehicles: { fleet_number: string } | null; profiles: { display_name: string | null } | null }[];
  const open = rows.filter((r) => r.status === "open");
  const done = rows.filter((r) => r.status !== "open").slice(0, 30);
  const when = (iso: string) => new Date(iso).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">⚠️ Сигнали за грешни данни</h1>
      <p className="text-muted">Спотърите съобщават, когато нещо в данните на кола не е вярно. Оправи го в Автопарк (админ) и натисни „Оправено“ – спотърът получава известие.</p>
      {open.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">Няма отворени сигнали. 🎉</p>
      ) : (
        <ul className="space-y-3">
          {open.map((r) => (
            <li key={r.id} className="space-y-2 rounded-card border border-amber-300 bg-surface p-4 shadow-card">
              <p className="text-xs text-muted">
                <Link href={`/${lang}/bus/${r.vehicles?.fleet_number ?? ""}`} className="font-bold text-sea-600 hover:underline">
                  {r.vehicles?.fleet_number}
                </Link>{" "}
                · <b>{FIELD[r.field] ?? r.field}</b> · {r.profiles?.display_name ?? "—"} · {when(r.created_at)}
              </p>
              <p className="break-words">{r.text}</p>
              <div className="flex flex-wrap items-center gap-3">
                <Link href={`/${lang}/admin/fleet`} className="text-sm font-semibold text-sea-600 hover:underline">
                  🚌 Към Автопарк (админ)
                </Link>
              </div>
              <ResolveReport id={r.id} />
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer font-display text-lg font-bold">Затворени ({done.length})</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {done.map((r) => (
              <li key={r.id} className="text-muted">
                {r.status === "done" ? "✓" : "✕"} <b>{r.vehicles?.fleet_number}</b> · {FIELD[r.field] ?? r.field}: {r.text}
                {r.admin_note && <i> – {r.admin_note}</i>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
