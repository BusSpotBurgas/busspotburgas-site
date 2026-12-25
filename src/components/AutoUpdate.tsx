"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { reloadHeld } from "@/lib/reload-lock";

const MINE = process.env.NEXT_PUBLIC_VERSION;
const EVERY = 60_000;
const CONTROLS = "button, input, textarea, select, label, summary, [role=button], [contenteditable=true]";

/**
 * Отворен отдавна сайт (най-вече приложението на телефона) работи със стария код и след обновяване.
 * При връщане към него питаме коя версия е на живо; ако е друга, презареждаме – но само ако на тази
 * страница още нищо не е натискано или писано. Иначе чакаме да се отвори друга страница.
 */
export function AutoUpdate() {
  const pathname = usePathname();
  const touched = useRef(false);
  const fresh = useRef<string | null>(null);
  const last = useRef(0);
  const at = useRef(pathname);

  useEffect(() => {
    const reload = () => {
      const v = fresh.current;
      if (!v || touched.current || reloadHeld()) return;
      try {
        // Само веднъж за една версия – да не се върти, ако някъде е останало старо копие
        if (sessionStorage.getItem("reloaded-for") === v) return;
        sessionStorage.setItem("reloaded-for", v);
      } catch {
        return;
      }
      location.reload();
    };

    const check = async () => {
      if (document.visibilityState !== "visible") return;
      if (!fresh.current && Date.now() - last.current > EVERY) {
        last.current = Date.now();
        try {
          const r = await fetch("/api/version", { cache: "no-store" });
          const { v } = (await r.json()) as { v?: string };
          if (r.ok && v && v !== MINE) fresh.current = v;
        } catch {
          return; // без интернет – следващия път
        }
      }
      reload();
    };

    if (at.current !== pathname) {
      at.current = pathname;
      touched.current = false;
      void check();
    } else if (!last.current) {
      last.current = Date.now(); // току-що зареден – версията е новата
    }

    const touch = (e: Event) => {
      if (e.type !== "click" || (e.target as Element | null)?.closest?.(CONTROLS)) touched.current = true;
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    for (const n of ["click", "input", "change"]) document.addEventListener(n, touch, true);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
      for (const n of ["click", "input", "change"]) document.removeEventListener(n, touch, true);
    };
  }, [pathname]);

  return null;
}
