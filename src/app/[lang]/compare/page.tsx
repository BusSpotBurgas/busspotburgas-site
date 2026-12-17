import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { allRows } from "@/lib/all-rows";
import { getCurrentUser } from "@/lib/auth";
import { getFleet } from "@/lib/fleet";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { createPublicClient } from "@/lib/supabase/server";

type Dict = Awaited<ReturnType<typeof getDictionary>>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: PageProps<"/[lang]/compare">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).compare.title };
}

export default async function ComparePage({ params, searchParams }: PageProps<"/[lang]/compare">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">⚖️ {t.compare.title}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t.compare.lead}</p>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-card bg-surface" />}>
        <Compare lang={lang} t={t} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Compare({ lang, t, searchParams }: { lang: string; t: Dict; searchParams: PageProps<"/[lang]/compare">["searchParams"] }) {
  const [sp, me, fleet] = await Promise.all([searchParams, getCurrentUser(), getFleet()]);
  const db = createPublicClient();
  // Само спотъри със снимки – иначе няма какво да сравняваме
  const rows = await allRows<{ user_id: string; vehicles: { fleet_number: string; model_id: string } | null }>((a, b) =>
    db.from("photos").select("user_id,vehicles(fleet_number,model_id)").eq("status", "approved").not("user_id", "is", null).order("id").range(a, b)
  );
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { data: people } = ids.length ? await db.from("profiles").select("id,display_name").in("id", ids) : { data: [] };
  const spotters = ((people ?? []) as { id: string; display_name: string | null }[])
    .filter((p) => p.display_name)
    .sort((x, y) => (x.display_name ?? "").localeCompare(y.display_name ?? "", "bg"));

  if (spotters.length < 2) return <p className="mt-6 rounded-card border border-line bg-surface p-6 text-center text-muted">{t.compare.notEnough}</p>;

  const pickId = (v: unknown, fallback?: string) => (typeof v === "string" && UUID.test(v) && spotters.some((s) => s.id === v) ? v : fallback);
  const a = pickId(sp.a, spotters.some((s) => s.id === me?.id) ? me?.id : spotters[0]?.id);
  const b = pickId(sp.b, spotters.find((s) => s.id !== a)?.id);
  const name = (id?: string) => spotters.find((s) => s.id === id)?.display_name ?? "—";
  const set = (id?: string) => new Set(rows.filter((r) => r.user_id === id && r.vehicles).map((r) => r.vehicles!.fleet_number));
  const A = set(a);
  const B = set(b);
  const both = [...A].filter((x) => B.has(x));
  const onlyA = [...A].filter((x) => !B.has(x));
  const onlyB = [...B].filter((x) => !A.has(x));
  const sortNum = (l: string[]) => [...l].sort((x, y) => x.length - y.length || x.localeCompare(y));
  const modelOf = new Map(fleet.vehicles.map((v) => [v.fleet_number, v.model_id]));

  const select = (n: "a" | "b", value?: string) => (
    <select name={n} defaultValue={value} aria-label={n === "a" ? "A" : "B"} className="w-full rounded-lg border border-line bg-surface px-3 py-2">
      {spotters.map((s) => (
        <option key={s.id} value={s.id}>
          {s.display_name}
        </option>
      ))}
    </select>
  );
  const chips = (list: string[], tone: string) =>
    list.length ? (
      <div className="flex flex-wrap gap-1.5">
        {sortNum(list).map((n) => (
          <Link key={n} href={`/${lang}/bus/${n}`} className={`num rounded-lg px-2 py-1 text-sm font-bold ${tone}`}>
            {n}
          </Link>
        ))}
      </div>
    ) : (
      <p className="text-sm text-muted">—</p>
    );

  return (
    <div className="mt-6 space-y-6">
      <form action={`/${lang}/compare`} className="grid grid-cols-1 items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-card sm:grid-cols-[1fr_auto_1fr_auto]">
        {select("a", a)}
        <span className="text-center font-display text-lg font-bold text-muted">vs</span>
        {select("b", b)}
        <button className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600">{t.compare.go}</button>
      </form>

      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          { v: A.size, l: name(a) },
          { v: both.length, l: t.compare.both },
          { v: B.size, l: name(b) },
        ].map((x, i) => (
          <div key={i} className="rounded-card border border-line bg-surface p-4 shadow-card">
            <p className="num text-3xl font-extrabold">{x.v}</p>
            <p className="truncate text-xs text-muted">{x.l}</p>
          </div>
        ))}
      </div>

      <section className="overflow-x-auto rounded-card border border-line bg-surface p-4 shadow-card">
        <h2 className="mb-3 font-display text-lg font-bold">{t.compare.byModel}</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="pb-2 font-semibold">{t.compare.model}</th>
              <th className="pb-2 text-right font-semibold">{name(a)}</th>
              <th className="pb-2 text-right font-semibold">{name(b)}</th>
              <th className="pb-2 text-right font-semibold">{t.compare.of}</th>
            </tr>
          </thead>
          <tbody>
            {fleet.models.map((m) => {
              const total = fleet.vehicles.filter((v) => v.model_id === m.id).length;
              const ca = [...A].filter((n) => modelOf.get(n) === m.id).length;
              const cb = [...B].filter((n) => modelOf.get(n) === m.id).length;
              return (
                <tr key={m.id} className="border-t border-line">
                  <td className="py-1.5">
                    <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: m.color }} />
                    {m.name}
                  </td>
                  <td className={`num py-1.5 text-right font-bold ${ca > cb ? "text-sea-600" : ""}`}>{ca}</td>
                  <td className={`num py-1.5 text-right font-bold ${cb > ca ? "text-sea-600" : ""}`}>{cb}</td>
                  <td className="num py-1.5 text-right text-muted">{total}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <section className="space-y-2 rounded-card border border-line bg-surface p-4 shadow-card">
          <h3 className="font-semibold">
            {t.compare.only} {name(a)}
          </h3>
          {chips(onlyA, "bg-sea-50 text-sea-700")}
        </section>
        <section className="space-y-2 rounded-card border border-line bg-surface p-4 shadow-card">
          <h3 className="font-semibold">{t.compare.both}</h3>
          {chips(both, "bg-sand")}
        </section>
        <section className="space-y-2 rounded-card border border-line bg-surface p-4 shadow-card">
          <h3 className="font-semibold">
            {t.compare.only} {name(b)}
          </h3>
          {chips(onlyB, "bg-[#f3e8ff] text-[#6b21a8]")}
        </section>
      </div>
    </div>
  );
}
