"use client";

import { useEffect } from "react";

/** Регистрира service worker-а, за да може сайтът да се инсталира като приложение.
 *  При разработка (localhost) го махаме, заедно със запазените файлове –
 *  иначе браузърът показва стари стилове, защото там имената на файловете не се сменят. */
export function RegisterSW() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
      return;
    }
    (async () => {
      const regs = await navigator.serviceWorker.getRegistrations();
      if (!regs.length) return;
      await Promise.all(regs.map((r) => r.unregister()));
      if ("caches" in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
      location.reload();
    })().catch(() => {});
  }, []);
  return null;
}
