"use client";

import { useEffect, useRef, useState } from "react";
import { useInstall } from "@/lib/install";

const KEY = "install-later";

const STEPS = {
  bg: {
    ios: ["Натисни „Сподели“ (квадратче със стрелка нагоре)", "Избери „Добави към началния екран“", "Натисни „Добави“"],
    android: ["Отвори менюто ⋮ на браузъра", "Избери „Инсталиране“ или „Добавяне към началния екран“", "Потвърди"],
    inapp: ["Копирай адреса с копчето долу", "Отвори Chrome (на iPhone: Safari) и го постави", "Оттам сайтът се слага като приложение"],
  },
  en: {
    ios: ["Tap Share (the square with an arrow up)", "Choose “Add to Home Screen”", "Tap “Add”"],
    android: ["Open the browser menu ⋮", "Choose “Install” or “Add to Home screen”", "Confirm"],
    inapp: ["Copy the address with the button below", "Open Chrome (Safari on iPhone) and paste it", "From there you can add the site as an app"],
  },
};

/** Който отвори картата в браузър, първо го каним да сложи сайта като приложение. Пита при всяко ново отваряне на сайта. */
export function InstallGate({ lang }: { lang: string }) {
  const { mode, done, install } = useInstall();
  const ref = useRef<HTMLDialogElement>(null);
  const [later, setLater] = useState(false);
  const [copied, setCopied] = useState(false);
  const en = lang === "en";
  const show = !later && mode !== null && mode !== "app" && mode !== "none";

  useEffect(() => {
    const el = ref.current;
    if (!show || !el) return;
    try {
      if (sessionStorage.getItem(KEY) === "1") return;
    } catch {}
    if (!el.open) el.showModal();
    // Next пази страницата скрита след излизане – отворен прозорец би заключил останалите
    return () => el.close();
  }, [show]);

  if (!show) return null;
  const close = () => {
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {}
    setLater(true);
  };
  const steps = mode === "prompt" ? null : STEPS[en ? "en" : "bg"][mode];
  const main = "mt-5 block w-full rounded-xl bg-sea-500 px-4 py-3 text-center font-semibold text-white hover:bg-sea-600";
  return (
    <dialog ref={ref} className="live-sheet" aria-labelledby="install-t" onCancel={close}>
      <div className="p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={64} height={64} className="rounded-2xl" />
        <h2 id="install-t" className="mt-4 font-display text-2xl font-bold leading-tight text-balance">
          {done ? (en ? "The app is on its way" : "Приложението се инсталира") : en ? "Get the map as an app" : "Свали картата като приложение"}
        </h2>
        <p className="mt-2 text-muted">
          {done
            ? en
              ? "Look for the “busspot” icon on your home screen and open the map from there."
              : "Потърси иконата „busspot“ при другите приложения и отваряй картата оттам."
            : en
              ? "It opens with one tap, on the full screen. It is free and takes almost no space."
              : "Отваря се с едно докосване и на цял екран. Безплатно е и почти не заема място."}
        </p>
        {!done && steps && (
          <ol className="mt-4 space-y-2.5">
            {steps.map((s, i) => (
              <li key={s} className="flex items-start gap-3">
                <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-sea-50 text-sm font-bold text-sea-700">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        )}
        {!done && mode === "prompt" && (
          <button type="button" onClick={install} className={main}>
            {en ? "Install" : "Инсталирай"}
          </button>
        )}
        {!done && mode === "inapp" && (
          <button
            type="button"
            className={main}
            onClick={() => navigator.clipboard?.writeText(location.origin + location.pathname).then(() => setCopied(true), () => {})}
          >
            {copied ? (en ? "Copied" : "Копирано") : en ? "Copy the address" : "Копирай адреса"}
          </button>
        )}
        <button type="button" onClick={close} className="mt-3 w-full rounded-xl px-4 py-3 text-sm font-semibold text-muted hover:bg-canvas">
          {done ? (en ? "Close" : "Затвори") : en ? "Continue in the browser" : "Продължи в браузъра"}
        </button>
      </div>
    </dialog>
  );
}
