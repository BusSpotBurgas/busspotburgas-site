"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type LedItem = { line: string; place: string; number: string };

const ROWS = 16;
const GAP = 7; // диоди между линията и текста
const OFF = "#1d150a";
const ON = "#ffb52e";

/** Текст → кои диоди светят (рисува се дребно и се чете по точки). */
function bitmap(text: string, font: string) {
  const c = document.createElement("canvas");
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.font = font;
  c.width = Math.max(1, Math.ceil(x.measureText(text).width) + 2);
  c.height = ROWS;
  x.font = font;
  x.fillStyle = "#fff";
  x.fillText(text, 1, ROWS * 0.94);
  const d = x.getImageData(0, 0, c.width, ROWS).data;
  return { w: c.width, on: (i: number, j: number) => i >= 0 && i < c.width && d[(j * c.width + i) * 4 + 3] > 112 };
}

/** Рисува лента от диоди веднъж; после само се мести готовата картинка – не товари телефона. */
function strip(cols: number, p: number, on: (i: number, j: number) => boolean) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(cols * p));
  c.height = Math.round(ROWS * p);
  const x = c.getContext("2d")!;
  for (const lit of [false, true]) {
    x.beginPath();
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < ROWS; j++)
        if (on(i, j) === lit) {
          x.moveTo((i + 0.96) * p, (j + 0.5) * p);
          x.arc((i + 0.5) * p, (j + 0.5) * p, p * 0.46, 0, 7);
        }
    x.fillStyle = lit ? ON : OFF;
    x.fill();
  }
  return c;
}

/**
 * Табела като на автобус: линия, спирка и номер на последно снимана кола; сменя се на няколко секунди.
 * Работи само докато се вижда; при „по-малко движение“ сменя без анимация.
 */
export function LedSign({ items, lang, plain = false }: { items: LedItem[]; lang: string; /** само табела, без връзка към кола */ plain?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState(0);
  const cur = items[at % items.length];

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !items.length) return;
    const g = cv.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-led") || "Arial Narrow";
    const font = `600 ${ROWS * 1.28}px ${family}, "Arial Narrow", sans-serif`;
    let timer = 0;
    let raf = 0;
    let dead = false;
    let seen = false;
    let i = 0;
    let shown: HTMLCanvasElement | null = null;
    let p = 1;
    let cols = 1;

    const size = () => {
      const b = cv.getBoundingClientRect();
      const q = Math.min(devicePixelRatio || 1, 2);
      cv.width = Math.round(b.width * q);
      cv.height = Math.round(b.height * q);
      p = cv.height / ROWS;
      cols = Math.floor(cv.width / p);
      shown = null;
    };

    const make = (it: LedItem) => {
      const L = bitmap(it.line || " ", font);
      const D = bitmap(it.place, font);
      const N = bitmap(it.number, font);
      const a = it.line ? L.w + GAP : 0;
      const z = cols - N.w;
      const room = z - a - 4;
      const long = D.w > room;
      const full = strip(cols, p, (x, y) => (x < a - 3 ? L.on(x, y) : x >= z ? N.on(x - z, y) : !long && x >= a && D.on(x - a, y)));
      const loop = D.w + 22;
      return { full, a, room, long, loop, text: long ? strip(loop, p, (x, y) => D.on(x, y)) : null };
    };

    const wait = (ms: number, fn: () => void) => {
      timer = window.setTimeout(fn, ms);
    };

    const show = () => {
      if (dead || !seen || !cv.width || !cv.height) return;
      const it = items[i % items.length];
      const m = make(it);
      setAt(i % items.length);
      const paintText = (off: number) => {
        if (!m.text) return;
        const x0 = Math.round(m.a * p);
        const w = Math.round(m.room * p);
        g.save();
        g.beginPath();
        g.rect(x0, 0, w, cv.height);
        g.clip();
        g.clearRect(x0, 0, w, cv.height);
        for (let x = x0 - Math.round(off * p); x < x0 + w; x += Math.round(m.loop * p)) g.drawImage(m.text, x, 0);
        g.restore();
      };
      const settled = () => {
        g.clearRect(0, 0, cv.width, cv.height);
        g.drawImage(m.full, 0, 0);
        paintText(0);
        shown = document.createElement("canvas");
        shown.width = cv.width;
        shown.height = cv.height;
        shown.getContext("2d")!.drawImage(cv, 0, 0);
        const next = () => {
          i++;
          show();
        };
        if (items.length < 2 && !m.long) return;
        if (!m.long || calm) return wait(4200, next);
        let off = 0;
        const step = () => {
          if (dead || !seen) return;
          if (++off > m.loop) return wait(1400, next);
          paintText(off % m.loop);
          wait(66, step);
        };
        wait(1300, step);
      };
      const old = shown;
      if (!old || calm) return settled();
      // изтрива се отляво надясно, диод по диод
      const from = performance.now();
      const wipe = (now: number) => {
        if (dead) return;
        const e = Math.floor(Math.min(1, (now - from) / 520) * (cols + 8)) * p;
        if (e >= (cols + 8) * p) return settled();
        g.clearRect(0, 0, cv.width, cv.height);
        const w = Math.max(0, e - 8 * p);
        if (w > 0) g.drawImage(m.full, 0, 0, w, cv.height, 0, 0, w, cv.height);
        if (e < cv.width) g.drawImage(old, e, 0, cv.width - e, cv.height, e, 0, cv.width - e, cv.height);
        raf = requestAnimationFrame(wipe);
      };
      raf = requestAnimationFrame(wipe);
    };

    const stop = () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
    const io = new IntersectionObserver(([e]) => {
      const now = e.isIntersecting && !document.hidden;
      if (now === seen) return;
      seen = now;
      stop();
      if (seen) show();
    });
    const vis = () => {
      seen = false;
      stop();
      io.unobserve(cv);
      io.observe(cv);
    };
    let width = 0;
    const ro = new ResizeObserver(([e]) => {
      if (Math.abs(e.contentRect.width - width) < 1) return;
      width = e.contentRect.width;
      stop();
      size();
      if (seen) show();
    });
    document.fonts
      .load(font, "Бургас 17")
      .catch(() => null)
      .then(() => {
        if (dead) return;
        size();
        ro.observe(cv);
        io.observe(cv);
        document.addEventListener("visibilitychange", vis);
      });
    return () => {
      dead = true;
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, [items]);

  if (!cur) return null;
  const frame = "block rounded-xl bg-[#0a0805] px-2.5 py-2.5 shadow-[0_0_0_1px_#2c2821,0_10px_24px_rgb(15_27_38/0.22)]";
  const screen = <canvas ref={ref} aria-hidden="true" className="block h-11 w-full lg:h-14" />;
  if (plain) return <div role="img" aria-label={[cur.line, cur.place].filter(Boolean).join(", ")} className={frame}>{screen}</div>;
  return (
    <Link
      href={`/${lang}/bus/${cur.number}`}
      aria-label={[`№ ${cur.number}`, cur.line, cur.place].filter(Boolean).join(", ")}
      className={frame}
    >
      {screen}
    </Link>
  );
}
