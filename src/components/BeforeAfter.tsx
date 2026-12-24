"use client";

import { useState } from "react";

export type BAPhoto = { id: string; url: string; date: string; ad: string | null };

/** „Преди и сега“: две снимки една върху друга, плъзгачът показва колко от всяка се вижда. */
export function BeforeAfter({ photos, t }: { photos: BAPhoto[]; t: { title: string; before: string; now: string; hint: string } }) {
  const [a, setA] = useState(0); // най-старата
  const [b, setB] = useState(photos.length - 1); // най-новата
  const [pos, setPos] = useState(50);
  const A = photos[a];
  const B = photos[b];
  const label = (p: BAPhoto) => `${p.date}${p.ad ? ` · ${p.ad}` : ""}`;
  const pick = (value: number, set: (n: number) => void, name: string) => (
    <select
      aria-label={name}
      value={value}
      onChange={(e) => set(Number(e.target.value))}
      className="max-w-full rounded-lg border border-line bg-surface px-2 py-1 text-xs"
    >
      {photos.map((p, i) => (
        <option key={p.id} value={i}>
          {label(p)}
        </option>
      ))}
    </select>
  );

  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-card">
      <h2 className="font-display text-lg font-bold">🕰 {t.title}</h2>
      <p className="mt-1 text-xs text-muted">{t.hint}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5">
          <b>{t.before}:</b> {pick(a, setA, t.before)}
        </span>
        <span className="flex items-center gap-1.5">
          <b>{t.now}:</b> {pick(b, setB, t.now)}
        </span>
      </div>
      <div className="relative mt-3 aspect-video select-none overflow-hidden rounded-xl bg-night">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={B.url} alt="" className="absolute inset-0 size-full object-cover" draggable={false} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={A.url}
          alt=""
          className="absolute inset-0 size-full object-cover"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
          draggable={false}
        />
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,.6)]" style={{ left: `${pos}%` }}>
          <span className="absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#0F1B26] shadow-lift">⇆</span>
        </div>
        <span className="absolute left-2 top-2 rounded-md bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">{t.before}</span>
        <span className="absolute right-2 top-2 rounded-md bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">{t.now}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-label={t.title}
          className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
      </div>
    </section>
  );
}
