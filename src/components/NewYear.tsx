"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

/** 🎆 31 декември: колко остава до полунощ в България. След полунощ сам става „Кой ще качи първата снимка?“, а после – името на победителя. */
export function NewYearCountdown({ lang, year, midnight, winner }: { lang: string; year: number; midnight: number; winner: { id: string; name: string } | null }) {
  const en = lang === "en";
  // часът се знае чак на телефона – иначе сървърът и телефонът показват различни секунди
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((midnight - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [midnight]);
  const before = left === null || left > 0;
  const box = "flex min-h-24 flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-card border border-line bg-canvas px-5 py-4";
  return (
    <section className="mx-auto max-w-6xl px-5 pt-10 lg:px-4 lg:pt-14">
      {winner ? (
        <Link href={`/${lang}/spotter/${winner.id}`} className={`${box} hover:border-sea-300`}>
          <span className="font-display text-lg leading-snug">🎆 {en ? `The first photo of ${year} is by ${winner.name}` : `Първата снимка на ${year} е на ${winner.name}`}</span>
        </Link>
      ) : before ? (
        <div className={box}>
          <span>
            <span className="block font-display text-lg leading-snug">{en ? `Until ${year}` : `До ${year} остават`}</span>
            <span className="mt-0.5 block text-sm text-muted">{en ? "After midnight: who uploads the first photo?" : "След полунощ: кой ще качи първата снимка?"}</span>
          </span>
          <span role="timer" className="num text-4xl font-bold leading-none text-sea-600">
            {left === null ? "--:--:--" : `${pad(Math.floor(left / 3600))}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}`}
          </span>
        </div>
      ) : (
        <div className={box}>
          <span>
            <span className="block font-display text-lg leading-snug">🎆 {en ? `Happy ${year}!` : `Честита ${year}!`}</span>
            <span className="mt-0.5 block text-sm text-muted">{en ? "Who uploads the first photo? The winner gets a badge for good." : "Кой ще качи първата снимка? Победителят получава значка завинаги."}</span>
          </span>
          <Link href={`/${lang}/upload`} className="grid min-h-12 place-items-center rounded-xl bg-sea-500 px-5 font-semibold text-white hover:bg-sea-600">
            {en ? "Upload a photo" : "Качи снимка"}
          </Link>
        </div>
      )}
    </section>
  );
}
