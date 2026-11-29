"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { composeSign, drawLed } from "@/lib/led";

type D = { code: number; line: string; front: string; holiday?: boolean };
type T = { title: string; hint: string; score: string; streak: string; best: string; right: string; wrong: string; next: string };
type Q = { d: D; options: string[]; correct: string[] };

const COLS = 160;
const ROWS = 16;
const PITCH = 8;

/** Маршрутът без значение на посоката: „А - Б“ и „Б - А“ са един и същ маршрут. */
const routeKey = (front: string) =>
  front
    .split(/\s+[-–]\s+/)
    .map((x) => x.trim().toLowerCase())
    .sort()
    .join("|");

function shuffle<X>(a: X[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** „Познай линията“: виждаш табелата без номера и избираш линията от 4 отговора.
 *  Линиите със същия маршрут (напр. 11 и 12) се броят за верни и никога не са „грешен“ отговор. */
export function GuessLine({ dests, color, t }: { dests: D[]; color: string; t: T }) {
  // Само обикновени кодове с номер на линия
  const pool = useMemo(() => dests.filter((d) => d.line && !d.holiday), [dests]);
  const lines = useMemo(() => [...new Set(pool.map((d) => d.line))], [pool]);
  const [q, setQ] = useState<Q | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState({ ok: 0, all: 0, streak: 0 });
  const [best, setBest] = useState(0);
  const ref = useRef<HTMLCanvasElement>(null);

  const newQuestion = () => {
    const d = pool[Math.floor(Math.random() * pool.length)];
    const key = routeKey(d.front);
    const correct = [...new Set(pool.filter((x) => routeKey(x.front) === key).map((x) => x.line))];
    const others = shuffle(lines.filter((l) => !correct.includes(l))).slice(0, 3);
    setQ({ d, options: shuffle([d.line, ...others]), correct });
    setPicked(null);
  };

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBest(Number(localStorage.getItem("guess-line-best") ?? 0));
    } catch {}
    newQuestion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Табелата: целият маршрут (плъзга се, ако е дълъг); номерът се показва след отговора
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !q) return;
    cv.width = COLS * PITCH;
    cv.height = ROWS * PITCH;
    const ctx = cv.getContext("2d")!;
    const content = { num: picked ? q.d.line : "?", text: q.d.front };
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const offset = ((now - t0) / 1000) * 22; // колони в секунда
      const { data, scrolling } = composeSign(COLS, ROWS, content, offset);
      drawLed(ctx, data, COLS, ROWS, color, PITCH);
      if (scrolling) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [q, picked, color]);

  const answer = (l: string) => {
    if (!q || picked) return;
    setPicked(l);
    const ok = q.correct.includes(l);
    setScore((s) => {
      const streak = ok ? s.streak + 1 : 0;
      if (streak > best) {
        setBest(streak);
        try {
          localStorage.setItem("guess-line-best", String(streak));
        } catch {}
      }
      return { ok: s.ok + (ok ? 1 : 0), all: s.all + 1, streak };
    });
  };

  if (!q) return null;
  const ok = !!picked && q.correct.includes(picked);
  return (
    <section className="space-y-4 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold">🎲 {t.title}</h2>
        <p className="text-sm text-muted">
          {t.score}: <b className="text-ink">{score.ok}/{score.all}</b> · {t.streak}: <b className="text-ink">{score.streak}</b> · {t.best}: <b className="text-ink">{best}</b>
        </p>
      </div>
      <p className="text-sm text-muted">{t.hint}</p>
      <div className="rounded-xl bg-[#1b1c1f] p-2 ring-1 ring-black/40">
        <canvas ref={ref} className="block h-auto w-full rounded-md" role="img" aria-label={t.title} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {q.options.map((l) => {
          const state = !picked ? "" : q.correct.includes(l) ? "border-[#2fae4e] bg-[#2fae4e]/15" : l === picked ? "border-scrapped bg-scrapped/10" : "opacity-60";
          return (
            <button
              key={l}
              type="button"
              disabled={!!picked}
              onClick={() => answer(l)}
              className={`num rounded-xl border-2 border-line bg-canvas py-3 text-2xl font-extrabold transition hover:border-sea-300 ${state}`}
            >
              {l}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={`font-semibold ${ok ? "text-[#2fae4e]" : "text-scrapped"}`}>
            {ok ? t.right : t.wrong.replace("{x}", q.d.line)} · Dest {q.d.code}
          </p>
          <button type="button" onClick={newQuestion} className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600">
            {t.next} →
          </button>
        </div>
      )}
    </section>
  );
}
