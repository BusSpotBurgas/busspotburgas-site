"use client";

import { useEffect, useRef } from "react";
import { reportError } from "@/lib/report-error";

/**
 * Картата „София на живо“ (sofia-map/ → public/sofia/karta.html) в собствена рамка, за да не тежи на останалите страници.
 * Рамката се маха, щом човек излезе от страницата: Next я пази скрита, а картата иначе ще тегли данни на всеки 10 секунди.
 */
export function SofiaMap({ title, loading, src }: { title: string; loading: string; src: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const f = document.createElement("iframe");
    f.title = title;
    f.src = `/sofia/karta.html${window.location.hash}`;
    f.allow = "geolocation; screen-wake-lock; web-share; clipboard-write";
    f.className = "absolute inset-0 size-full border-0";
    el.append(f);
    // рамката е отделна страница – грешките ѝ не стигат до ErrorReporter
    f.onload = () => {
      f.contentWindow?.addEventListener("error", (e) => void reportError("map", e.error ?? e.message, e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : ""));
      f.contentWindow?.addEventListener("unhandledrejection", (e) => void reportError("map", e.reason));
    };
    return () => f.remove();
  }, [title]);
  return (
    <div ref={box} data-sofia data-src={src} className="relative h-[calc(100dvh-4rem-1px-env(safe-area-inset-bottom,0px))] bg-canvas">
      <p className="absolute inset-0 grid place-items-center text-muted">{loading}</p>
    </div>
  );
}
