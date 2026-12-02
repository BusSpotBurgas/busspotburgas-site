"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Лека коледна украса: сняг + лампички под горната лента (класът `xmas` на <html>, виж globals.css).
 * Само от 1 декември до 7 януари. Всеки може да я изключи – помни се на устройството (localStorage "xmas").
 */

export const XMAS_EVENT = "bsb-xmas";

export function isXmasSeason(d = new Date()) {
  return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 7);
}

function readOn() {
  try {
    return isXmasSeason() && localStorage.getItem("xmas") !== "off";
  } catch {
    return isXmasSeason();
  }
}

/** null = още не знаем (преди зареждане в браузъра); иначе дали е сезонът и дали е включена. */
function useXmasState() {
  const [st, setSt] = useState<{ on: boolean; season: boolean } | null>(null);
  useEffect(() => {
    const sync = () => setSt({ on: readOn(), season: isXmasSeason() });
    sync();
    window.addEventListener(XMAS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(XMAS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return st;
}
const useXmas = () => useXmasState()?.on ?? null;

function setXmas(on: boolean) {
  try {
    localStorage.setItem("xmas", on ? "on" : "off");
  } catch {}
  document.documentElement.classList.toggle("xmas", on);
  window.dispatchEvent(new Event(XMAS_EVENT));
}

/** Бутонът за вкл./изкл. (показва се само по Коледа). */
export function XmasToggle({ label, variant = "icon" }: { label: { on: string; off: string }; variant?: "icon" | "text" }) {
  const st = useXmasState();
  if (!st?.season) return null;
  const on = st.on;
  const text = on ? label.off : label.on;
  if (variant === "text") {
    return (
      <button type="button" onClick={() => setXmas(!on)} className="hover:text-ink hover:underline">
        {on ? "❄️" : "🎄"} {text}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setXmas(!on)}
      aria-label={text}
      title={text}
      aria-pressed={on}
      className="hidden size-9 place-items-center rounded-full text-lg hover:bg-sea-50 min-[480px]:grid"
    >
      <span aria-hidden="true" className={on ? "" : "opacity-50 grayscale"}>🎄</span>
    </button>
  );
}

/** Снегът – малко снежинки, бавно; спира, когато разделът не се гледа или човек иска по-малко движение. */
export function Snow() {
  const on = useXmas();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!on) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const count = Math.round(Math.min(60, Math.max(20, w / 25)));
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1 + Math.random() * 2.2,
      s: 0.25 + Math.random() * 0.6,
      d: Math.random() * Math.PI * 2,
    }));
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(50, now - last) / 16.7;
      last = now;
      ctx.clearRect(0, 0, w, h);
      // на светлата тема белият сняг не се вижда – там е леко синкав
      const dark = document.documentElement.classList.contains("dark");
      ctx.fillStyle = dark ? "rgba(255,255,255,0.85)" : "rgba(140,185,225,0.75)";
      ctx.shadowColor = dark ? "rgba(120,160,200,0.6)" : "rgba(60,120,180,0.35)";
      ctx.shadowBlur = 2;
      for (const f of flakes) {
        f.y += f.s * dt;
        f.d += 0.01 * dt;
        f.x += Math.sin(f.d) * 0.3 * dt;
        if (f.y > h + 5) {
          f.y = -5;
          f.x = Math.random() * w;
        }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const vis = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", vis);
      ctx.clearRect(0, 0, w, h);
    };
  }, [on]);

  if (!on) return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 h-full w-full" />;
}
