"use client";

import { useState, type PointerEvent } from "react";
import type { Race } from "@/lib/race";

const ROW = 46; // височина на един ред (място) в px

/** „Кой кого изпреварва“ – линия за всеки от първите; докосваш линия или име и останалите избледняват. */
export function RaceChart({ race, me, lang }: { race: Race; me: string | null; lang: string }) {
  const bg = lang !== "en";
  const { days, rows } = race;
  const [pick, setPick] = useState<{ row: number; step: number } | null>(null);
  const last = days.length - 1;
  if (last < 1 || rows.length < 2) return null;

  const h = rows.length * ROW;
  const y = (place: number) => (place - 0.5) * ROW;
  const x = (i: number) => (i / last) * 100;
  const day = (i: number) => (i === last ? (bg ? "сега" : "now") : days[i].slice(8) + "." + days[i].slice(5, 7));
  const photos = (n: number) => (bg ? `${n} ${n === 1 ? "снимка" : "снимки"}` : `${n} ${n === 1 ? "photo" : "photos"}`);

  const path = (places: (number | null)[]) => {
    let d = "";
    places.forEach((p, i) => {
      if (p === null) return;
      const prev = i > 0 ? places[i - 1] : null;
      const mid = x(i - 0.5);
      d += prev === null ? `M${x(i)} ${y(p)}` : `C${mid} ${y(prev)} ${mid} ${y(p)} ${x(i)} ${y(p)}`;
    });
    return d;
  };

  // Най-близката точка до пръста
  const near = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const step = Math.min(last, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * last)));
    const at = (e.clientY - box.top) / ROW + 0.5;
    let row = -1;
    rows.forEach((r, i) => {
      const p = r.places[step];
      if (p !== null && (row < 0 || Math.abs(p - at) < Math.abs(rows[row].places[step]! - at))) row = i;
    });
    if (row >= 0 && (pick?.row !== row || pick.step !== step)) setPick({ row, step });
  };

  const p = pick && rows[pick.row];
  const place = p ? p.places[pick.step] : null;
  return (
    <section aria-labelledby="race-h">
      <h2 id="race-h" className="font-display text-2xl">{bg ? "Кой кого изпреварва" : "Who is overtaking whom"}</h2>
      <p className="mt-1 min-h-10 text-sm text-muted" aria-live="polite">
        {p ? (
          <>
            <b className="text-ink">{p.name}</b>: {place ? (bg ? `${place}. място, ` : `place ${place}, `) : ""}
            {photos(p.totals[pick.step])} {pick.step === last ? (bg ? "досега" : "so far") : bg ? `до ${day(pick.step)}` : `by ${day(pick.step)}`}
          </>
        ) : bg ? (
          "Място по брой снимки в края на всяка седмица. Докосни линия или име."
        ) : (
          "Place by number of photos at the end of each week. Tap a line or a name."
        )}
      </p>
      <div className="mt-3 flex">
        <div
          className="race relative ml-2 min-w-0 flex-1 cursor-pointer touch-pan-y"
          style={{ height: h }}
          aria-hidden="true"
          onPointerDown={near}
          onPointerMove={(e) => e.pointerType === "mouse" && near(e)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setPick(null)}
        >
          {rows.map((_, i) => (
            <span key={i} className="absolute inset-x-0 h-px bg-line" style={{ top: y(i + 1) }} />
          ))}
          <div className="race-in absolute inset-0">
            {rows.map((r, i) => {
              const color = `var(--race-${i + 1})`;
              const on = !pick || pick.row === i;
              const w = r.uid === me || (pick && on) ? 5 : 3;
              return (
                <div key={r.uid} className="absolute inset-0 transition-opacity duration-150" style={{ opacity: on ? 1 : 0.15 }}>
                  <svg viewBox={`0 0 100 ${h}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                    <path d={path(r.places)} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </svg>
                  {r.places.map(
                    (pl, s) =>
                      pl !== null && (
                        <span
                          key={s}
                          className={`absolute -translate-1/2 rounded-full ring-2 ring-page ${s === last || (pick?.row === i && pick.step === s) ? "size-4" : "size-2.5"}`}
                          style={{ left: `${x(s)}%`, top: y(pl), background: color }}
                        />
                      )
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <ol className="ml-4 w-[38%] max-w-56 shrink-0">
          {rows.map((r, i) => {
            const was = r.places[last - 1];
            const move = was === null ? null : was - (i + 1);
            return (
              <li key={r.uid} style={{ height: ROW }}>
                <button
                  type="button"
                  aria-pressed={pick?.row === i}
                  onClick={() => setPick(pick?.row === i ? null : { row: i, step: last })}
                  className="flex size-full items-center gap-2 rounded-lg text-left"
                  style={{ opacity: !pick || pick.row === i ? 1 : 0.45 }}
                >
                  <span className="num w-4 text-lg">{i + 1}</span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className={`block truncate text-sm ${r.uid === me ? "font-bold" : "font-semibold"}`}>{r.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {r.totals[last]}
                      {move ? ` · ${move > 0 ? "▲" : "▼"} ${Math.abs(move)}` : ""}
                      {was === null ? (bg ? " · нов тук" : " · new here") : ""}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="mt-1 flex text-xs text-muted" aria-hidden="true">
        <div className="relative ml-2 h-5 flex-1">
          {days.map((d, i) => (i === last || (last - i) % 2 === 0) && (
            <span key={d} className="absolute -translate-x-1/2" style={{ left: `${x(i)}%` }}>{day(i)}</span>
          ))}
        </div>
        <div className="ml-4 w-[38%] max-w-56 shrink-0" />
      </div>
      <table className="sr-only">
        <caption>{bg ? "Място в края на всяка седмица" : "Place at the end of each week"}</caption>
        <thead>
          <tr><th>{bg ? "Спотър" : "Spotter"}</th>{days.map((d, i) => <th key={d}>{day(i)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.uid}><th>{r.name}</th>{r.places.map((v, i) => <td key={i}>{v ?? "–"}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
