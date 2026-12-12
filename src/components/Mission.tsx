import Link from "next/link";
import { getMissionToday } from "@/lib/challenges";
import { fmt } from "@/lib/fmt";
import type { Dictionary } from "@/lib/i18n";

/** Карта „🎯 Мисия на деня“ на началната страница. */
export async function MissionCard({ lang, t }: { lang: string; t: Dictionary["collect"] }) {
  const m = await getMissionToday();
  if (!m) return null;
  return <MissionCardView lang={lang} t={t} m={m} />;
}

export function MissionCardView({ lang, t, m }: { lang: string; t: Dictionary["collect"]; m: { line: string; points: number } }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <Link
        href={`/${lang}/challenges`}
        className="flex items-center gap-4 rounded-card border border-stop/40 bg-gradient-to-r from-sand to-surface p-4 shadow-card transition hover:shadow-lift"
      >
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-stop/15 text-3xl" aria-hidden="true">🎯</span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold uppercase tracking-wider text-stop">{t.missionTitle}</span>
          <span className="block font-display text-base font-bold leading-tight sm:text-lg">{fmt(t.missionText, { line: m.line })}</span>
          <span className="text-xs text-muted sm:text-sm">{t.missionMore}</span>
        </span>
        <span className="num shrink-0 rounded-full bg-run px-3 py-1 text-sm font-bold text-white">{fmt(t.missionPts, { n: m.points })}</span>
      </Link>
    </section>
  );
}
