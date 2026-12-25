"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const MAP_GAP = 5 * 60 * 1000;

/**
 * За админите: кой отваря лайв картата и дали през приложението. Влезлите са с име, гостите – само бройка
 * (телефонът на госта помни единствено, че днес вече е преброен; нищо за него не се праща).
 */
export function Usage() {
  const pathname = usePathname();
  const map = /\/live(\/|$)/.test(pathname);
  useEffect(() => {
    const id = setTimeout(async () => {
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const db = createClient();
        const member = Boolean((await db.auth.getSession()).data.session);
        const app = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as { standalone?: boolean }).standalone);
        const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Sofia" });
        const key = `use-${member ? "m" : "g"}${app ? "a" : "b"}`;
        const old = JSON.parse(localStorage.getItem(key) ?? "null") as { day: string; map: number } | null;
        const today = old?.day === day ? old : null;
        const visit = !today;
        const opened = map && (!today?.map || (member && Date.now() - today.map > MAP_GAP));
        if (!visit && !opened) return;
        const { error } = await db.rpc("track_use", { p_visit: visit, p_map: opened, p_app: app });
        if (!error) localStorage.setItem(key, JSON.stringify({ day, map: opened ? Date.now() : (today?.map ?? 0) }));
      } catch {
        // само статистика
      }
    }, 4000);
    return () => clearTimeout(id);
  }, [map]);
  return null;
}
