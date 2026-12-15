import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EventAdmin } from "@/components/Chronicle";
import { requireUser } from "@/lib/auth";
import { EVENT_ICON, EVENT_LABEL, type EventKind } from "@/lib/chronicle-shared";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminChroniclePage({ params }: PageProps<"/[lang]/admin/chronicle">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <List lang={lang} />
    </Suspense>
  );
}

async function List({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/chronicle`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const L = lang === "en" ? "en" : "bg";
  const db = await createSessionClient();
  const { data } = await db
    .from("vehicle_events")
    .select("id,event_date,kind,text,source_url,status,created_at,vehicles(fleet_number),profiles:user_id(display_name)")
    .eq("status", "pending")
    .order("created_at")
    .limit(200);
  const rows = (data ?? []) as unknown as { id: number; event_date: string; kind: EventKind; text: string; source_url: string | null; status: string; vehicles: { fleet_number: string } | null; profiles: { display_name: string | null } | null }[];
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">📜 {L === "bg" ? "Хроника на колите – за одобрение" : "Bus chronicle – to review"}</h1>
      {rows.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">{L === "bg" ? "Нищо не чака одобрение. 🎉" : "Nothing to review. 🎉"}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((e) => (
            <li key={e.id} className="space-y-1 rounded-card border border-line bg-surface p-4 shadow-card">
              <p className="text-xs text-muted">
                <Link href={`/${lang}/bus/${e.vehicles?.fleet_number ?? ""}`} className="font-bold text-sea-600 hover:underline">
                  {e.vehicles?.fleet_number}
                </Link>{" "}
                · {e.event_date.split("-").reverse().join(".")} · {EVENT_ICON[e.kind]} {EVENT_LABEL[L][e.kind]} · {e.profiles?.display_name ?? "—"}
              </p>
              <p className="break-words">{e.text}</p>
              {e.source_url && (
                <a href={e.source_url} target="_blank" rel="noopener noreferrer nofollow ugc" className="inline-block max-w-full truncate text-xs font-semibold text-sea-600 hover:underline">
                  🔗 {lang === "en" ? "Source" : "Източник"}: {e.source_url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}
                </a>
              )}
              <EventAdmin id={e.id} status={e.status} lang={lang} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
