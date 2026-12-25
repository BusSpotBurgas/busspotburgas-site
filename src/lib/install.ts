"use client";

import { useCallback, useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global {
  interface Window {
    /** Пази се от скрипта в layout.tsx: браузърът го праща веднъж, често преди React да е тръгнал. */
    __bip?: BIPEvent | null;
  }
}

/**
 * app – вече е отворено като приложение; prompt – инсталира се с едно копче; ios / android – на ръка от менюто;
 * inapp – отворен е вътре в TikTok, Viber и т.н., откъдето не може; none – компютър без тази възможност.
 */
export type InstallMode = "app" | "prompt" | "ios" | "android" | "inapp" | "none";

function detect(): InstallMode {
  if (window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return "app";
  if (window.__bip) return "prompt";
  const ua = navigator.userAgent;
  if (/FBAN|FBAV|Instagram|Viber|TikTok|musical_ly|Bytedance|; wv\)/i.test(ua)) return "inapp";
  if (/iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /android/i.test(ua) ? "android" : "none";
}

export function useInstall() {
  const [mode, setMode] = useState<InstallMode | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const look = () => setMode(detect());
    const ok = () => setDone(true);
    look();
    window.addEventListener("bip", look);
    window.addEventListener("appinstalled", ok);
    return () => {
      window.removeEventListener("bip", look);
      window.removeEventListener("appinstalled", ok);
    };
  }, []);
  const install = useCallback(async () => {
    const e = window.__bip;
    if (!e) return;
    window.__bip = null; // показва се само веднъж
    await e.prompt();
    if ((await e.userChoice).outcome === "accepted") setDone(true);
    else setMode(detect());
  }, []);
  return { mode, done, install };
}
