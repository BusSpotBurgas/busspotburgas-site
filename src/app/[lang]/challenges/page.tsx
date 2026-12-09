import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { challengeText } from "@/lib/challenge-text";
import { getChallenges, getMyChallengeProgress, sofiaToday, type Challenge } from "@/lib/challenges";
import { getFleet } from "@/lib/fleet";
import { getDictionary, hasLocale } from "@/lib/i18n";

type Dict = Awaited<ReturnType<typeof getDictionary>>;

export async function generateMetadata({ params }: PageProps<"/[lang]/challenges">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).challenges.title };
}

export default async function ChallengesPage({ params }: PageProps<"/[lang]/challenges">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      <h1 className="font-display text-[26px] font-extrabold tracking-tight min-[400px]:text-3xl sm:text-4xl">🎯 {t.challenges.title}</h1>
      <p className="mt-2 text-muted">{t.challenges.lead}</p>
      <details className="mt-4 rounded-card border border-line bg-surface p-4 shadow-card">
        <summary className="cursor-pointer font-semibold">ℹ️ {t.challenges.howTitle}</summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
          {(["how1", "how2", "how3", "how4", "how5"] as const).map((k) => (
            <li key={k}>{t.challenges[k]}</li>
          ))}
        </ul>
      </details>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-card bg-surface" />}>
        <List lang={lang} t={t} />
      </Suspense>
    </div>
  );
}

async function List({ lang, t }: { lang: string; t: Dict }) {
  await connection(); // днешната дата – винаги при заявката
  const [list, fleet, mine] = await Promise.all([getChallenges(), getFleet(), getMyChallengeProgress()]);
  const models = new Map(fleet.models.map((m) => [m.id, m.name]));
  const today = sofiaToday();
  const c = t.challenges;
  const active = list.filter((x) => x.starts_on <= today && today <= x.ends_on);
  const upcoming = list.filter((x) => today < x.starts_on).reverse();
  const ended = list.filter((x) => today > x.ends_on);
  const daysLeft = (x: Challenge) => Math.round((new Date(x.ends_on + "T12:00:00Z").getTime() - new Date(today + "T12:00:00Z").getTime()) / 864e5);
  const fmt = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", { day: "numeric", month: "short" });

  const leftText = (x: Challenge) => {
    const n = daysLeft(x);
    return n <= 0 ? c.lastDay : n === 1 ? c.left1 : c.left.replace("{n}", String(n));
  };

  const card = (x: Challenge, state: "active" | "upcoming" | "ended") => {
    const me = mine.get(x.id);
    const done = Math.min(me?.done ?? 0, x.target);
    const ok = done >= x.target;
    const pending = ok ? 0 : Math.min(me?.pending ?? 0, x.target - done);
    return (
      <li key={x.id} className={`rounded-card border bg-surface p-4 shadow-card ${ok ? "border-[#2fae4e]/50" : "border-line"}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-lg font-bold">{x.title}</p>
            <p className="text-sm">{challengeText(x, c, models)}</p>
            {x.description && <p className="mt-1 text-sm text-muted">{x.description}</p>}
            <p className="mt-1 text-xs text-muted">📅 {c.period.replace("{a}", fmt(x.starts_on)).replace("{b}", fmt(x.ends_on))}</p>
          </div>
          <span className="shrink-0 rounded-full bg-sand px-3 py-1 text-sm font-bold">+{x.points}</span>
        </div>
        {state !== "upcoming" && (
          <div className="mt-3">
            <div className="flex h-2.5 overflow-hidden rounded-full bg-canvas">
              <div className={`h-full ${ok ? "bg-[#2fae4e]" : "bg-sea-500"}`} style={{ width: `${(done / x.target) * 100}%` }} />
              {pending > 0 && <div className="h-full bg-sea-500/35" style={{ width: `${(pending / x.target) * 100}%` }} />}
            </div>
            <p className="mt-1 flex flex-wrap justify-between gap-x-3 text-xs text-muted">
              <span>
                {done} / {x.target} {c.vehiclesShort} {ok && `· ✅ ${c.completed}`}
                {pending > 0 && ` · ⏳ ${c.pendingN.replace("{n}", String(pending))}`}
              </span>
              <span>{state === "active" ? leftText(x) : c.ended}</span>
            </p>
          </div>
        )}
        {state === "upcoming" && <p className="mt-2 text-xs text-muted">{c.startsOn.replace("{d}", fmt(x.starts_on))}</p>}
      </li>
    );
  };

  if (!list.length) return <p className="mt-6 rounded-card border border-line bg-surface p-6 text-center text-muted">{c.none}</p>;
  return (
    <div className="mt-6 space-y-8">
      {active.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">{c.active}</h2>
          <ul className="space-y-3">{active.map((x) => card(x, "active"))}</ul>
        </section>
      )}
      {upcoming.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">{c.upcoming}</h2>
          <ul className="space-y-3">{upcoming.map((x) => card(x, "upcoming"))}</ul>
        </section>
      )}
      {ended.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold text-muted">{c.ended}</h2>
          <ul className="space-y-3 opacity-80">{ended.map((x) => card(x, "ended"))}</ul>
        </section>
      )}
    </div>
  );
}
