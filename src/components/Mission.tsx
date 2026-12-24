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
    <section className="mx-auto max-w-6xl px-5 pt-10 lg:px-4">
      <Link
        href={`/${lang}/challenges`}
        className="flex items-center gap-4 rounded-card bg-canvas p-4"
      >
        <span className="num grid h-16 min-w-20 shrink-0 place-items-center rounded-xl bg-[#0a0805] px-3 text-2xl text-[#ffb52e]" aria-hidden="true">{m.line}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-muted">{t.missionTitle}</span>
          <span className="block font-display text-[15px] leading-snug sm:text-lg">{fmt(t.missionText, { line: m.line })}</span>
          <span className="hidden text-sm text-muted sm:inline">{t.missionMore}</span>
        </span>
        <span className="num shrink-0 rounded-full bg-run px-3 py-1 text-sm font-bold text-white">{fmt(t.missionPts, { n: m.points })}</span>
      </Link>
    </section>
  );
}
