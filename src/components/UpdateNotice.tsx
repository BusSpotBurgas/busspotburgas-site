"use client";

import { useEffect, useState } from "react";

// Съобщение „Ще има обновяване“ – показва се на всички до UNTIL, после изчезва само.
// За ново съобщение: смени UNTIL (UTC). Празно = изключено.
const UNTIL = "2026-12-15T19:30:00Z";

export function UpdateNotice({ lang }: { lang: string }) {
  const [show, setShow] = useState(false);
  const [modal, setModal] = useState(false);
  useEffect(() => {
    const check = () => {
      const on = Boolean(UNTIL) && Date.now() < new Date(UNTIL).getTime();
      setShow(on);
      if (!on) setModal(false);
    };
    // първата проверка – веднага след показване (не директно в ефекта)
    const first = setTimeout(() => {
      check();
      if (UNTIL && Date.now() < new Date(UNTIL).getTime() && sessionStorage.getItem(`upd-${UNTIL}`) !== "1") setModal(true);
    }, 0);
    const id = setInterval(check, 30000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (!show) return null;
  const bg = lang !== "en";
  const until = new Date(UNTIL).toLocaleTimeString(bg ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia", hour: "2-digit", minute: "2-digit" });
  const title = bg ? "🛠 Предстои обновяване на сайта" : "🛠 Site update coming";
  const text = bg
    ? `Моля, не качвайте снимки до ${until} ч. – може да не се запишат. Всичко друго работи. Благодарим!`
    : `Please don't upload photos until ${until} – they may not be saved. Everything else works. Thanks!`;
  return (
    <>
      <div className="sticky top-16 z-30 border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-sm font-semibold text-amber-900 print:hidden">
        {title} · {text}
      </div>
      {modal && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4 print:hidden" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-card bg-surface p-6 text-center shadow-lift">
            <p className="text-4xl">🛠</p>
            <h2 className="mt-2 font-display text-xl font-extrabold">{title}</h2>
            <p className="mt-2 text-sm">{text}</p>
            <button
              type="button"
              onClick={() => {
                sessionStorage.setItem(`upd-${UNTIL}`, "1");
                setModal(false);
              }}
              className="mt-4 w-full rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white hover:bg-sea-600"
            >
              {bg ? "Разбрах" : "Got it"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
