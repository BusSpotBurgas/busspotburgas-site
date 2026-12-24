import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminChallenges } from "@/components/AdminChallenges";
import { allRows } from "@/lib/all-rows";
import { requireUser } from "@/lib/auth";
import { challengeText } from "@/lib/challenge-text";
import { getChallenges, sofiaToday } from "@/lib/challenges";
import { getFleet } from "@/lib/fleet";
import { createSessionClient } from "@/lib/supabase/server";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminChallengesPage({ params }: PageProps<"/[lang]/admin/challenges">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Admin lang={lang} />
    </Suspense>
  );
}

async function Admin({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/challenges`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const [list, fleet] = await Promise.all([getChallenges(), getFleet()]);
  // Участници: кой е отбелязал снимка за предизвикателството и кой вече е взел точките
  const ids = list.map((x) => x.id);
  const sdb = await createSessionClient();
  const [entries, { data: paid }] = ids.length
    ? await Promise.all([
        allRows<{ user_id: string | null; status: string; challenge_ids: number[]; profiles: { display_name: string | null } | null }>((a, b) =>
          sdb.from("photos").select("user_id,status,challenge_ids,profiles:user_id(display_name)").overlaps("challenge_ids", ids).order("id").range(a, b)
        ),
        sdb.from("points_ledger").select("user_id,ref").eq("reason", "challenge").in("ref", ids.map(String)),
      ])
    : [[], { data: [] }];
  const people = new Map<number, Map<string, { name: string; approved: number; pending: number; rejected: number; done: boolean }>>();
  for (const e of entries) {
    if (!e.user_id) continue;
    for (const cid of e.challenge_ids) {
      if (!ids.includes(cid)) continue;
      const m = people.get(cid) ?? new Map();
      const p = m.get(e.user_id) ?? { name: e.profiles?.display_name ?? "—", approved: 0, pending: 0, rejected: 0, done: false };
      if (e.status === "approved") p.approved++;
      else if (e.status === "pending") p.pending++;
      else p.rejected++;
      m.set(e.user_id, p);
      people.set(cid, m);
    }
  }
  for (const r of (paid ?? []) as { user_id: string; ref: string }[]) {
    const p = people.get(Number(r.ref))?.get(r.user_id);
    if (p) p.done = true;
  }
  const models = new Map(fleet.models.map((m) => [m.id, m.name]));
  const today = sofiaToday();
  const c = t.challenges;
  const rows = list.map((x) => ({
    id: x.id,
    title: x.title,
    description: x.description ?? "",
    kind: x.kind,
    param: x.param ?? "",
    target: x.target,
    text: challengeText(x, c, models),
    points: x.points,
    starts_on: x.starts_on,
    ends_on: x.ends_on,
    state: today < x.starts_on ? c.upcoming : today > x.ends_on ? c.ended : c.active,
    participants: [...(people.get(x.id)?.values() ?? [])].sort((a, b) => Number(b.done) - Number(a.done) || b.approved - a.approved),
  }));
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">🎯 {c.title}</h1>
      <p className="text-muted">{c.adminLead}</p>
      <details className="rounded-card border border-sea-500/30 bg-sea-500/5 p-4" open={rows.length === 0}>
        <summary className="cursor-pointer font-display text-lg font-bold">{c.guideTitle}</summary>
        <div className="mt-3 space-y-3 text-sm">
          <div>
            <p className="font-semibold">{c.g1t}</p>
            <p>{c.g1}</p>
          </div>
          <div>
            <p className="font-semibold">{c.g2t}</p>
            <ul className="list-disc space-y-1 pl-5">
              {(["g2a", "g2b", "g2c", "g2d", "g2e"] as const).map((k) => (
                <li key={k}>{c[k]}</li>
              ))}
            </ul>
          </div>
          {(["g3", "g4", "g5"] as const).map((k) => (
            <div key={k}>
              <p className="font-semibold">{c[`${k}t`]}</p>
              <p>{c[k]}</p>
            </div>
          ))}
        </div>
      </details>
      <AdminChallenges rows={rows} models={fleet.models.map((m) => ({ id: m.id, name: m.name }))} t={c} />
    </div>
  );
}
