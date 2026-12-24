"use client";

import { useEffect, useState } from "react";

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

/** Снегът – само два слоя, които видеокартата мести (globals.css, .snow); не товари телефона. */
export function Snow() {
  return useXmas() ? <div aria-hidden="true" className="snow" /> : null;
}
