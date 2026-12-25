"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LiveMapArt } from "./LiveMapArt";

const KEY = "live-intro";
const UNTIL = Date.parse("2027-01-16T00:00:00+02:00");
/** Там човек върши нещо – не го прекъсваме. */
const QUIET = /\/(live|upload|login|register|admin|settings|onboarding|mfa|forgot-password|reset-password)(\/|$)/;

/** „Вече има лайв карта“ – веднъж на човек. */
export function LiveIntro({ lang }: { lang: string }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDialogElement>(null);
  const [show, setShow] = useState(false);
  const en = lang === "en";

  useEffect(() => {
    const seen = () => {
      try {
        return localStorage.getItem(KEY) === "1";
      } catch {
        return true;
      }
    };
    if (Date.now() > UNTIL || seen()) return;
    if (/\/live(\/|$)/.test(pathname)) {
      try {
        localStorage.setItem(KEY, "1");
      } catch {}
      return;
    }
    if (QUIET.test(pathname)) return;
    const id = setTimeout(() => {
      // Ако е отворен друг прозорец, чака следващата страница
      if (!seen() && !document.querySelector("dialog[open],[role=dialog]")) setShow(true);
    }, 2500);
    return () => clearTimeout(id);
  }, [pathname]);

  useEffect(() => {
    if (show && !ref.current?.open) ref.current?.showModal();
  }, [show]);

  if (!show) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
    ref.current?.close();
    setShow(false);
  };
  return (
    <dialog ref={ref} className="live-sheet" aria-labelledby="live-intro-t" onCancel={close} onClick={(e) => e.target === e.currentTarget && close()}>
      <LiveMapArt />
      <div className="p-6">
        <h2 id="live-intro-t" className="font-display text-2xl font-bold leading-tight text-balance">
          {en ? "A live map of Sofia is here" : "Вече има лайв карта на София"}
        </h2>
        <p className="mt-2 text-muted">
          {en
            ? "See buses, trams and trolleybuses moving right now, with their number, delay and next stops."
            : "Виж автобусите, трамваите и тролеите, докато се движат: с номера на колата, закъснението и следващите спирки."}
        </p>
        <Link href={`/${lang}/live`} onClick={close} className="mt-5 block w-full rounded-xl bg-sea-500 px-4 py-3 text-center font-semibold text-white hover:bg-sea-600">
          {en ? "Open the map" : "Отвори картата"}
        </Link>
        <button type="button" onClick={close} className="mt-1 w-full rounded-xl px-4 py-3 text-sm font-semibold text-muted hover:bg-canvas">
          {en ? "Later" : "По-късно"}
        </button>
      </div>
    </dialog>
  );
}
