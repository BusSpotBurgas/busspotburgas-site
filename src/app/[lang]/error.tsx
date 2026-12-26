"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { reportError } from "@/lib/report-error";

/**
 * Ако страница се счупи (временен проблем със сървъра, нова версия на сайта и т.н.),
 * вместо „This page couldn't load“ – опитваме веднъж сами и даваме бутони.
 */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const { lang } = useParams<{ lang?: string }>();
  const bg = lang !== "en";
  const tried = useRef(false);

  useEffect(() => {
    console.error(error);
    // Нова версия на сайта → старата страница не намира файловете си → презареждаме изцяло
    const msg = error instanceof Error ? error.message : String(error);
    if (/Failed to find Server Action|ChunkLoadError|Loading chunk|deployment/i.test(msg)) {
      let again = false;
      try {
        again = Date.now() - Number(sessionStorage.getItem("bsb-reload") ?? 0) < 30000;
        sessionStorage.setItem("bsb-reload", String(Date.now()));
      } catch {}
      if (!again) {
        window.location.reload();
        return;
      }
    }
    if (tried.current) return;
    tried.current = true;
    void reportError("page", error);
    const id = setTimeout(() => retry(), 1500);
    return () => clearTimeout(id);
  }, [error, retry]);

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <p className="text-4xl">🚌💨</p>
      <h1 className="mt-3 font-display text-xl font-extrabold">{bg ? "Страницата не се зареди" : "The page didn't load"}</h1>
      <p className="mt-2 text-sm text-muted">{bg ? "Опитваме отново… Ако не стане, натисни бутона." : "Trying again… If it doesn't work, press the button."}</p>
      <div className="mt-5 flex justify-center gap-2">
        <button onClick={() => retry()} className="rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white hover:bg-sea-600">
          {bg ? "Опитай пак" : "Try again"}
        </button>
        <button onClick={() => window.location.reload()} className="rounded-xl border border-line px-4 py-2.5 font-semibold hover:bg-canvas">
          {bg ? "Презареди" : "Reload"}
        </button>
      </div>
    </div>
  );
}
