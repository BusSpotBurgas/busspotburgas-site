"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const FEED = "https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions";
type Now = { tram: number; bus: number; trolley: number };

/** Чете само колкото трябва от GTFS-RT (protobuf): колите с курс и координати, по вид на линията. */
export function countVehicles(u8: Uint8Array): Now {
  const td = new TextDecoder();
  const read = (i: number, end: number) => {
    const o: Record<number, [number, number][]> = {};
    const varint = () => {
      let r = 0, m = 1, c: number;
      do {
        c = u8[i++];
        r += (c & 127) * m;
        m *= 128;
      } while (c & 128);
      return r;
    };
    while (i < end) {
      const k = varint(), f = Math.floor(k / 8), w = k & 7;
      if (w === 0) varint();
      else if (w === 1) i += 8;
      else if (w === 5) i += 4;
      else if (w === 2) {
        const n = varint();
        (o[f] ??= []).push([i, i + n]);
        i += n;
      } else throw new Error("pb");
    }
    return o;
  };
  const now: Now = { tram: 0, bus: 0, trolley: 0 };
  for (const e of read(0, u8.length)[2] ?? []) {
    const vehicle = read(...e)[4]?.[0];
    if (!vehicle) continue;
    const v = read(...vehicle);
    const route = v[1] && v[2] ? read(...v[1][0])[5]?.[0] : undefined;
    if (!route) continue;
    const id = td.decode(u8.subarray(...route));
    now[id.startsWith("TM") ? "tram" : id.startsWith("TB") ? "trolley" : "bus"]++;
  }
  return now;
}

/** „Сега в София“ на началната: колко коли са по линиите в момента. Тегли (23 KB) чак когато се види на екрана. */
export function SofiaNow({ lang }: { lang: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [now, setNow] = useState<Now | null>(null);
  const en = lang === "en";
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let stop = false;
    const io = new IntersectionObserver(([x]) => {
      if (!x.isIntersecting) return;
      io.disconnect();
      fetch(FEED, { signal: AbortSignal.timeout(10000) })
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => !stop && setNow(countVehicles(new Uint8Array(b))))
        .catch(() => {}); // остава само връзката към картата
    });
    io.observe(el);
    return () => {
      stop = true;
      io.disconnect();
    };
  }, []);
  const total = now ? now.tram + now.bus + now.trolley : 0;
  const kinds = now && [
    { c: "#BE1E2D", n: now.bus, t: en ? "buses" : now.bus === 1 ? "автобус" : "автобуса" },
    { c: "#F7941D", n: now.tram, t: en ? "trams" : now.tram === 1 ? "трамвай" : "трамвая" },
    { c: "#1C7FB6", n: now.trolley, t: en ? "trolleybuses" : now.trolley === 1 ? "тролей" : "тролея" },
  ];
  return (
    <section className="mx-auto max-w-6xl px-5 pt-10 lg:px-4 lg:pt-14">
      <Link ref={ref} href={`/${lang}/live`} className="flex min-h-20 items-center gap-4 rounded-card border border-line bg-canvas px-5 py-4 hover:border-sea-300">
        <span className="relative size-3 shrink-0 rounded-full bg-run text-run animate-pulse-dot motion-reduce:animate-none" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">
            {total ? (en ? `${total} vehicles on Sofia's lines right now` : `${total} коли са по линиите на София сега`) : en ? "Live map of Sofia" : "Лайв карта на София"}
          </span>
          <span className="mt-0.5 flex min-h-5 flex-wrap gap-x-3.5 text-sm text-muted">
            {total && kinds
              ? kinds.filter((k) => k.n).map((k) => (
                  <span key={k.t} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="size-2 rounded-full" style={{ background: k.c }} aria-hidden="true" />
                    {k.n} {k.t}
                  </span>
                ))
              : en ? "See the buses, trams and trolleybuses move" : "Виж автобусите, трамваите и тролеите в движение"}
          </span>
        </span>
        <span className="shrink-0 text-xl text-sea-600" aria-hidden="true">→</span>
      </Link>
    </section>
  );
}
