import Link from "next/link";
import { nextRank } from "@/lib/game";
import { EARNED_HOW, titleText } from "@/lib/shop";

type Earned = { id: string; progress: number; goal: number };

/** Ред с лента за напредъка */
function Row({ icon, title, sub, pct, href }: { icon: string; title: string; sub: string; pct: number; href?: string }) {
  const body = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-canvas text-xl">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <b className="truncate text-sm">{title}</b>
          <span className="shrink-0 text-xs font-semibold text-muted">{sub}</span>
        </span>
        <span className="mt-1 block h-2 overflow-hidden rounded-full bg-line">
          <span className="block h-full rounded-full bg-gradient-to-r from-sea-400 to-sea-600" style={{ width: `${Math.max(3, Math.min(100, pct))}%` }} />
        </span>
      </span>
    </>
  );
  return href ? (
    <Link href={href} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-canvas">
      {body}
    </Link>
  ) : (
    <div className="flex items-center gap-3 p-2">{body}</div>
  );
};
/** „Колко ти остава“: до следващия ранг, най-близките титли, картите и 7-те дни подред */
export function HowMuchLeft({
  lang,
  total,
  ranks,
  earned,
  cards,
  days,
}: {
  lang: string;
  total: number;
  ranks: Record<string, string>;
  earned: Earned[];
  cards: { have: number; all: number };
  days: number;
}) {
  const bg = lang !== "en";
  const next = nextRank(total);
  const close = earned
    .filter((e) => e.progress < e.goal)
    .sort((a, b) => b.progress / b.goal - a.progress / a.goal)
    .slice(0, 3);
  const toWeek = 7 - (days % 7 || 7) || 7;

  const prevMin = [0, 150, 600, 2000, 5000].filter((m) => m <= total).pop() ?? 0;
  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-card">
      <h2 className="mb-1 px-2 font-display text-lg font-bold">🎯 {bg ? "Колко ти остава" : "How much is left"}</h2>
      <div className="grid gap-1 sm:grid-cols-2">
        {next ? (
          <Row
            icon="⭐"
            title={`${bg ? "До ранг" : "To rank"} ${ranks[next.id]}`}
            sub={bg ? `още ${next.min - total} т.` : `${next.min - total} pts left`}
            pct={((total - prevMin) / (next.min - prevMin)) * 100}
          />
        ) : (
          <Row icon="🏆" title={bg ? "Ти си Легенда!" : "You are a Legend!"} sub="" pct={100} />
        )}
        <Row icon="🃏" title={bg ? "Колекционерски карти" : "Collectible cards"} sub={`${cards.have} / ${cards.all}`} pct={cards.all ? (cards.have / cards.all) * 100 : 0} href={`/${lang}/me/cards`} />
        {close.map((e) => (
          <Row
            key={e.id}
            icon={titleText(e.id, lang).split(" ")[0]}
            title={titleText(e.id, lang).split(" ").slice(1).join(" ")}
            sub={`${e.progress} / ${e.goal}`}
            pct={(e.progress / e.goal) * 100}
            href={`/${lang}/shop`}
          />
        ))}
        <Row
          icon="🔥"
          title={bg ? "До бонуса за 7 дни подред" : "To the 7-day bonus"}
          sub={bg ? `още ${toWeek} ${toWeek === 1 ? "ден" : "дни"}` : `${toWeek} day(s)`}
          pct={((7 - toWeek) / 7) * 100}
        />
      </div>
      {close.length > 0 && (
        <p className="mt-1 px-2 text-xs text-muted">
          {bg ? "Титлите: " : "Titles: "}
          {close.map((e) => (bg ? EARNED_HOW[e.id]?.bg : EARNED_HOW[e.id]?.en)).join(" · ")}
        </p>
      )}
    </section>
  );
}
