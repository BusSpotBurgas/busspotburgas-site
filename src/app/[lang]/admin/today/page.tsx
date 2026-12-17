import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { allRows } from "@/lib/all-rows";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { publicPhotoUrl, sofiaDay } from "@/lib/photo-shared";
import { createSessionClient } from "@/lib/supabase/server";
import { sofiaMidnight } from "@/lib/week";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function TodayPage({ params, searchParams }: PageProps<"/[lang]/admin/today">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-8" />}>
      <Today lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

type Ph = {
  id: string;
  status: string;
  line: string;
  place: string;
  ad: string | null;
  no_ad: boolean | null;
  detour: boolean | null;
  detour_note: string | null;
  new_ad: boolean | null;
  breakdown: boolean | null;
  breakdown_note: string | null;
  vehicle_id: number;
  created_at: string;
  author_name: string | null;
  vehicles: { fleet_number: string } | null;
};

function Box({ icon, title, n, children }: { icon: string; title: string; n: number; children: ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-card">
      <h2 className="font-display text-lg font-bold">
        {icon} {title} <span className={n ? "text-sea-600" : "text-muted"}>({n})</span>
      </h2>
      {n === 0 ? <p className="mt-1 text-sm text-muted">Нищо.</p> : <ul className="mt-2 space-y-2">{children}</ul>}
    </section>
  );
}

function Item({ p, lang, children }: { p: Ph; lang: string; children: ReactNode }) {
  const time = (iso: string) => new Date(iso).toLocaleTimeString("bg-BG", { timeZone: "Europe/Sofia", hour: "2-digit", minute: "2-digit" });
  return (
    <li className="flex items-center gap-3 rounded-xl border border-line p-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.status === "approved" ? <img src={publicPhotoUrl(p.id, "thumb")} alt="" className="aspect-video w-24 shrink-0 rounded-lg object-cover" /> : <span className="grid aspect-video w-24 shrink-0 place-items-center rounded-lg bg-canvas text-xs text-muted">чака</span>}
      <div className="min-w-0 flex-1 text-sm">
        <p>
          <Link href={p.status === "approved" ? `/${lang}/photo/${p.id}` : `/${lang}/admin/queue`} className="font-bold text-sea-600 hover:underline">
            {p.vehicles?.fleet_number}
          </Link>{" "}
          · линия {p.line} · {p.place} · {p.author_name ?? "—"} · {time(p.created_at)}
          {p.status !== "approved" && <b className="ml-1 text-amber-700">· чака одобрение</b>}
        </p>
        {children}
      </div>
    </li>
  );
}

async function Today({ lang, searchParams }: { lang: Locale; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(lang, `/${lang}/admin/today`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const sp = await searchParams;
  const today = sofiaDay();
  const day = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const from = sofiaMidnight(day);
  const next = new Date(`${day}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const to = sofiaMidnight(next.toISOString().slice(0, 10));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - i);
    return d.toISOString().slice(0, 10);
  });

  const db = await createSessionClient();
  const cols = "id,status,line,place,ad,no_ad,detour,detour_note,new_ad,breakdown,breakdown_note,vehicle_id,created_at,author_name,vehicles(fleet_number)";
  const [{ data: ph }, { data: reps }, { data: evs }] = await Promise.all([
    db.from("photos").select(cols).neq("status", "rejected").gte("created_at", from).lt("created_at", to).order("created_at", { ascending: false }).limit(500),
    db.from("vehicle_reports").select("id,field,text,status,vehicles(fleet_number)").gte("created_at", from).lt("created_at", to),
    db.from("vehicle_events").select("id,kind,text,status,vehicles(fleet_number)").gte("created_at", from).lt("created_at", to),
  ]);
  const photos = (ph ?? []) as unknown as Ph[];

  // Смяна на реклама: сравняваме с предишната одобрена снимка на същата кола (преди тази)
  const vIds = [...new Set(photos.map((p) => p.vehicle_id))];
  const prev = vIds.length
    ? await allRows<{ vehicle_id: number; ad: string | null; no_ad: boolean | null }>((a, b) =>
        db.from("photos").select("vehicle_id,ad,no_ad,created_at").eq("status", "approved").in("vehicle_id", vIds).lt("created_at", from).order("created_at", { ascending: false }).order("id").range(a, b)
      )
    : [];
  const before = new Map<number, string | null>();
  for (const r of prev) if (!before.has(r.vehicle_id)) before.set(r.vehicle_id, r.no_ad ? null : r.ad);
  const k = (x: string | null) => (x ?? "").toLowerCase().replace(/[„“"'\s.-]/g, "");
  const adChanges = photos.filter((p) => before.has(p.vehicle_id) && k(p.no_ad ? null : p.ad) !== k(before.get(p.vehicle_id) ?? null));
  // по една на кола
  const seen = new Set<number>();
  const adChangesUniq = adChanges.filter((p) => (seen.has(p.vehicle_id) ? false : (seen.add(p.vehicle_id), true)));

  const detours = photos.filter((p) => p.detour);
  const breaks = photos.filter((p) => p.breakdown);
  const newAds = photos.filter((p) => p.new_ad);
  const label = (x: string | null) => x ?? "без реклама";



  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">📊 Странни неща {day === today ? "днес" : day.split("-").reverse().join(".")}</h1>
      <p className="text-muted">Всичко необичайно от качените снимки и сигналите за деня – обходи, аварии, нови реклами, смени на реклами.</p>
      <div className="flex flex-wrap gap-2">
        {days.map((d) => (
          <Link key={d} href={`/${lang}/admin/today?d=${d}`} className={`rounded-full border px-3 py-1 text-sm font-semibold ${d === day ? "border-sea-500 bg-sea-500 text-white" : "border-line bg-surface hover:border-sea-300"}`}>
            {d === today ? "Днес" : d.slice(8, 10) + "." + d.slice(5, 7)}
          </Link>
        ))}
      </div>
      <p className="text-sm text-muted">Качени снимки този ден: <b className="text-ink">{photos.length}</b></p>

      <Box icon="🚧" title="По променен маршрут" n={detours.length}>
        {detours.map((p) => (
          <Item key={p.id} p={p} lang={lang}>{p.detour_note && <p className="text-xs text-amber-800">„{p.detour_note}“</p>}</Item>
        ))}
      </Box>
      <Box icon="🛠" title="Аварии / на буксир" n={breaks.length}>
        {breaks.map((p) => (
          <Item key={p.id} p={p} lang={lang}>{p.breakdown_note && <p className="text-xs text-red-700">„{p.breakdown_note}“</p>}</Item>
        ))}
      </Box>
      <Box icon="🎨" title="Нови реклами (отбелязани от спотъра)" n={newAds.length}>
        {newAds.map((p) => (
          <Item key={p.id} p={p} lang={lang}><p className="text-xs font-semibold text-violet-700">{p.ad}</p></Item>
        ))}
      </Box>
      <Box icon="🤖" title="Смяна на реклама спрямо предишната снимка" n={adChangesUniq.length}>
        {adChangesUniq.map((p) => (
          <Item key={p.id} p={p} lang={lang}>
            <p className="text-xs">
              <b>{label(before.get(p.vehicle_id) ?? null)}</b> → <b>{label(p.no_ad ? null : p.ad)}</b>
            </p>
          </Item>
        ))}
      </Box>
      <Box icon="⚠️" title="Сигнали за грешни данни" n={(reps ?? []).length}>
        {((reps ?? []) as unknown as { id: number; field: string; text: string; status: string; vehicles: { fleet_number: string } | null }[]).map((r) => (
          <li key={r.id} className="text-sm">
            <b>{r.vehicles?.fleet_number}</b>: {r.text} <span className="text-xs text-muted">({r.status === "open" ? "отворен" : "затворен"})</span>
          </li>
        ))}
      </Box>
      <Box icon="📜" title="Нови записи в хрониките" n={(evs ?? []).length}>
        {((evs ?? []) as unknown as { id: number; kind: string; text: string; status: string; vehicles: { fleet_number: string } | null }[]).map((e) => (
          <li key={e.id} className="text-sm">
            <b>{e.vehicles?.fleet_number}</b>: {e.text} <span className="text-xs text-muted">({e.status === "pending" ? "чака" : e.status === "approved" ? "одобрен" : "отказан"})</span>
          </li>
        ))}
      </Box>
      <p className="text-xs text-muted">
        <Link href={`/${lang}/admin/vehicle-reports`} className="font-semibold text-sea-600 hover:underline">⚠️ Всички сигнали →</Link> ·{" "}
        <Link href={`/${lang}/admin/chronicle`} className="font-semibold text-sea-600 hover:underline">📜 Хроника за одобрение →</Link>
      </p>
    </div>
  );
}
