import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CancelRequest, RequestForm } from "@/components/Requests";
import { getCurrentUser } from "@/lib/auth";
import { hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[lang]/requests">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "Photo requests" : "Заявки за снимки" };
}

export default async function RequestsPage({ params, searchParams }: PageProps<"/[lang]/requests">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const bg = lang !== "en";
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{bg ? "Заявки за снимки" : "Photo requests"}</h1>
      <p className="text-muted">
        {bg
          ? "Искаш снимка на някоя кола – с нова реклама, отвътре, нощем? Пусни заявка. Първият, който качи одобрена снимка на колата след заявката, взима +15 бонус точки."
          : "Want a photo of a bus – with a new ad, inside, at night? Post a request. The first spotter whose photo of that bus is approved after the request gets +15 bonus points."}
      </p>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-card bg-surface" />}>
        <List lang={lang} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = {
  id: number;
  text: string;
  status: "open" | "done" | "cancelled";
  user_id: string | null;
  photo_id: string | null;
  created_at: string;
  done_at: string | null;
  vehicles: { fleet_number: string } | null;
  author: { display_name: string | null } | null;
  doer: { display_name: string | null } | null;
};

async function List({ lang, searchParams }: { lang: Locale; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const fleet = typeof sp.fleet === "string" ? sp.fleet.replace(/\D/g, "").slice(0, 6) : "";
  const bg = lang !== "en";
  const user = await getCurrentUser();
  const db = await createSessionClient();
  const cols = "id,text,status,user_id,photo_id,created_at,done_at,vehicles(fleet_number),author:profiles!photo_requests_user_id_fkey(display_name),doer:profiles!photo_requests_fulfilled_by_fkey(display_name)";
  const [{ data: open }, { data: done }] = await Promise.all([
    db.from("photo_requests").select(cols).eq("status", "open").order("created_at", { ascending: false }).limit(200),
    db.from("photo_requests").select(cols).eq("status", "done").order("done_at", { ascending: false }).limit(20),
  ]);
  const openRows = (open ?? []) as unknown as Row[];
  const doneRows = (done ?? []) as unknown as Row[];
  const day = (iso: string) => new Date(iso).toLocaleDateString(bg ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia", day: "numeric", month: "short" });
  const bus = (r: Row) => r.vehicles?.fleet_number ?? "?";

  return (
    <>
      {user ? (
        <RequestForm lang={lang} fleet={fleet} />
      ) : (
        <p className="rounded-card border border-line bg-surface p-4 text-sm">
          <Link href={`/${lang}/login?next=/${lang}/requests`} className="font-semibold text-sea-600 hover:underline">
            {bg ? "Влез" : "Log in"}
          </Link>{" "}
          {bg ? "за да пуснеш заявка." : "to post a request."}
        </p>
      )}

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold">
          {bg ? "Отворени заявки" : "Open requests"} <span className="text-muted">({openRows.length})</span>
        </h2>
        {openRows.length === 0 ? (
          <p className="rounded-card border border-line bg-surface p-5 text-center text-sm text-muted">{bg ? "Няма отворени заявки." : "No open requests."}</p>
        ) : (
          <ul className="space-y-2">
            {openRows.map((r) => (
              <li key={r.id} className={`flex flex-wrap items-center gap-3 rounded-card border bg-surface p-3 shadow-card ${fleet && bus(r) === fleet ? "border-sea-400" : "border-line"}`}>
                <Link href={`/${lang}/bus/${bus(r)}`} className="rounded-lg bg-ink px-3 py-1.5 font-display text-lg font-extrabold text-white hover:bg-sea-600">
                  {bus(r)}
                </Link>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{r.text}</p>
                  <p className="text-xs text-muted">
                    {r.author?.display_name ?? (bg ? "Бивш спотър" : "Former spotter")} · {day(r.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Link href={`/${lang}/upload?bus=${bus(r)}`} className="rounded-lg bg-sea-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sea-600">
                    📸 {bg ? "Качи" : "Upload"} · +15
                  </Link>
                  {user && (user.id === r.user_id || user.profile.role === "admin") && <CancelRequest id={r.id} lang={lang} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {doneRows.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold">✅ {bg ? "Изпълнени наскоро" : "Recently fulfilled"}</h2>
          <ul className="space-y-2">
            {doneRows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-surface p-3 text-sm">
                <span className="font-display font-extrabold">{bus(r)}</span>
                <span className="min-w-0 flex-1 break-words text-muted">{r.text}</span>
                <span>
                  🏅 <b>{r.doer?.display_name ?? "—"}</b>
                  {r.done_at ? ` · ${day(r.done_at)}` : ""}
                </span>
                {r.photo_id && (
                  <Link href={`/${lang}/photo/${r.photo_id}`} className="font-semibold text-sea-600 hover:underline">
                    {bg ? "Снимката →" : "Photo →"}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
