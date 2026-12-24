"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { closePollAction, createPollAction, deletePollAction, votePollAction } from "@/lib/poll-actions";

type PollView = { id: number; question: string; options: string[]; endsAt: string; open: boolean; counts: number[]; total: number; mine: number | null };

/** Анкета: гласуваш с едно натискане, после виждаш резултата с ленти */
export function PollCard({ poll, lang, canVote }: { poll: PollView; lang: string; canVote: boolean }) {
  const bg = lang !== "en";
  const router = useRouter();
  const [mine, setMine] = useState(poll.mine);
  const [counts, setCounts] = useState(poll.counts);
  const [err, setErr] = useState<string>();
  const [pending, run] = useTransition();
  const total = counts.reduce((a, b) => a + b, 0);
  const showResults = mine !== null || !poll.open || !canVote;
  const max = Math.max(...counts, 1);
  const vote = (i: number) =>
    run(async () => {
      const prev = mine;
      setMine(i);
      setCounts((c) => c.map((n, k) => n + (k === i ? 1 : 0) - (k === prev ? 1 : 0)));
      const r = await votePollAction(poll.id, i);
      if ("error" in r) {
        setErr(r.error === "closed" ? (bg ? "Анкетата е приключила." : "This poll is closed.") : bg ? "Не стана – опитай пак." : "Failed – try again.");
        setMine(prev);
        setCounts(poll.counts);
      } else router.refresh();
    });
  const ends = new Date(poll.endsAt).toLocaleDateString(bg ? "bg-BG" : "en-GB", { day: "numeric", month: "short", timeZone: "Europe/Sofia" });
  return (
    <div className="rounded-card border border-line bg-surface p-5 shadow-card">
      <p className="text-xs font-bold uppercase tracking-wider text-sea-600">
        📊 {bg ? "Анкета" : "Poll"} · {poll.open ? (bg ? `до ${ends}` : `until ${ends}`) : bg ? "приключила" : "closed"}
      </p>
      <h3 className="mt-1 font-display text-lg font-bold">{poll.question}</h3>
      <ul className="mt-3 space-y-2">
        {poll.options.map((o, i) => {
          const pct = total ? Math.round((counts[i] / total) * 100) : 0;
          const lead = showResults && counts[i] === max && total > 0;
          return (
            <li key={i}>
              {showResults ? (
                <button
                  type="button"
                  disabled={!poll.open || !canVote || pending}
                  onClick={() => vote(i)}
                  className={`relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-left text-sm ${mine === i ? "border-sea-500" : "border-line"} ${poll.open && canVote ? "hover:border-sea-300" : "cursor-default"}`}
                >
                  <span className={`absolute inset-y-0 left-0 transition-all duration-700 ${lead ? "bg-sea-100" : "bg-canvas"}`} style={{ width: `${pct}%` }} />
                  <span className="relative flex items-center justify-between gap-2">
                    <span className={lead ? "font-bold" : ""}>
                      {mine === i && "✓ "}
                      {o}
                    </span>
                    <span className="text-xs font-semibold text-muted">
                      {pct}% · {counts[i]}
                    </span>
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => vote(i)}
                  className="w-full rounded-xl border border-line px-3 py-2.5 text-left text-sm font-semibold transition hover:-translate-y-0.5 hover:border-sea-400 hover:bg-sea-50"
                >
                  {o}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-muted">
        {total} {bg ? (total === 1 ? "глас" : "гласа") : total === 1 ? "vote" : "votes"}
        {mine !== null && poll.open && (bg ? " · можеш да смениш гласа си" : " · you can change your vote")}
        {!canVote && poll.open && (bg ? " · влез, за да гласуваш" : " · log in to vote")}
        {poll.open && (bg ? " · админите виждат кой как е гласувал" : " · admins can see who voted for what")}
      </p>
      {err && <p className="mt-1 text-sm text-scrapped">{err}</p>}
    </div>
  );
}

/** Админ: нова анкета */
export function NewPoll() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const [days, setDays] = useState(7);
  const [msg, setMsg] = useState<{ ok: boolean; t: string }>();
  const [pending, run] = useTransition();
  const input = "w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm";
  return (
    <section className="space-y-2 rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="font-display text-lg font-bold">➕ Нова анкета</h2>
      <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} placeholder="Въпрос, напр. „Кой е най-красивият модел?“" className={input} />
      {opts.map((o, i) => (
        <div key={i} className="flex gap-2">
          <input value={o} onChange={(e) => setOpts(opts.map((x, k) => (k === i ? e.target.value : x)))} maxLength={80} placeholder={`Отговор ${i + 1}`} className={input} />
          {opts.length > 2 && (
            <button type="button" onClick={() => setOpts(opts.filter((_, k) => k !== i))} className="px-2 text-scrapped" aria-label="Махни">
              ✕
            </button>
          )}
        </div>
      ))}
      {opts.length < 6 && (
        <button type="button" onClick={() => setOpts([...opts, ""])} className="text-sm font-semibold text-sea-600 hover:underline">
          + Още отговор
        </button>
      )}
      <label className="flex items-center gap-2 text-sm">
        Отворена за
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-lg border border-line bg-canvas px-2 py-1">
          {[1, 3, 7, 14, 30].map((d) => (
            <option key={d} value={d}>
              {d} {d === 1 ? "ден" : "дни"}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(async () => {
              const r = await createPollAction(q, opts, days);
              if ("error" in r) return setMsg({ ok: false, t: r.error === "options" ? "Трябват поне 2 отговора." : r.error === "question" ? "Напиши въпрос." : "Нещо се обърка." });
              setQ("");
              setOpts(["", ""]);
              setMsg({ ok: true, t: "Пусната ✔ – вижда се на началната страница." });
              router.refresh();
            })
          }
          className="rounded-xl bg-sea-500 px-5 py-2.5 font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          {pending ? "…" : "Пусни анкетата"}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-run" : "text-scrapped"}`}>{msg.t}</span>}
      </div>
    </section>
  );
}

export function PollAdminButtons({ id, open }: { id: number; open: boolean }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  return (
    <span className="flex gap-3 text-sm font-semibold">
      {open && (
        <button type="button" disabled={pending} onClick={() => run(async () => (await closePollAction(id), router.refresh()))} className="text-amber-700 hover:underline">
          ⏹ Приключи сега
        </button>
      )}
      <button type="button" disabled={pending} onClick={() => confirm("Да изтрия ли анкетата с гласовете?") && run(async () => (await deletePollAction(id), router.refresh()))} className="text-scrapped hover:underline">
        Изтрий
      </button>
    </span>
  );
}
