"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Прозорец „Какво ново“ – излиза веднъж на всеки посетител след ново обновяване.
// За следващо обновяване: смени RELEASE (и добави карта в /updates). SHOW_UNTIL = до кога да излиза.
const RELEASE = "2026-12-15";
const SHOW_UNTIL = "2026-12-29T22:00:00Z";
const KEY = `whatsnew-${RELEASE}`;

export function WhatsNew({ lang }: { lang: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      if (Date.now() > new Date(SHOW_UNTIL).getTime()) return;
      if (localStorage.getItem(KEY) === "1") return;
      if (location.pathname.endsWith("/updates")) return localStorage.setItem(KEY, "1");
      setOpen(true);
    }, 800);
    return () => clearTimeout(t);
  }, []);
  const close = () => {
    localStorage.setItem(KEY, "1");
    setOpen(false);
  };
  if (!open || pathname.endsWith("/updates")) return null;
  const bg = lang !== "en";
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4 print:hidden" role="dialog" aria-modal="true" onClick={close}>
      <div className="w-full max-w-sm overflow-hidden rounded-card bg-surface text-center shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="bg-gradient-to-r from-sea-500 to-sea-700 px-6 py-5 text-white">
          <p className="text-4xl">✨</p>
          <h2 className="mt-1 font-display text-xl font-extrabold">{bg ? "Сайтът е обновен!" : "The site has been updated!"}</h2>
        </div>
        <div className="p-6">
          <p className="text-sm">
            {bg
              ? "Има нови неща: 🟢 онлайн статус, 📜 хроника на колите, 🏷 стикер с QR код, 🎁 подаръци за топ спотърите и още."
              : "New: online status, bus chronicle, QR stickers, gifts for top spotters and more."}
          </p>
          <Link href={`/${lang}/updates`} onClick={close} className="mt-4 block w-full rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white hover:bg-sea-600">
            {bg ? "Виж какво е новото →" : "See what's new →"}
          </Link>
          <button type="button" onClick={close} className="mt-2 w-full rounded-xl px-4 py-2 text-sm font-semibold text-muted hover:bg-canvas">
            {bg ? "По-късно" : "Later"}
          </button>
        </div>
      </div>
    </div>
  );
}
