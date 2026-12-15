"use client";

import { useEffect } from "react";
import { touchSeenAction } from "@/lib/presence-actions";
import { seenInfo } from "@/lib/seen";

/** Пинг „тук съм“ – при отваряне и на всеки 4 минути, докато страницата е видима. */
export function Presence() {
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState === "visible") touchSeenAction().catch(() => {});
    };
    ping();
    const id = setInterval(ping, 4 * 60 * 1000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);
  return null;
}

/** Зелена точка „На линия“ или сив текст „Видян преди…“. */
export function SeenBadge({ iso, lang, compact = false }: { iso: string | null | undefined; lang: string; compact?: boolean }) {
  const s = seenInfo(iso, lang);
  if (!s) return null;
  if (compact && !s.online) return null;
  return (
    <span suppressHydrationWarning className={`inline-flex items-center gap-1 text-xs font-semibold ${s.online ? "text-run" : "text-muted"}`} title={s.label}>
      <span className={`inline-block size-2.5 rounded-full ${s.online ? "bg-run" : "bg-line"}`} aria-hidden="true" />
      {!compact && <span suppressHydrationWarning>{s.label}</span>}
      {compact && <span className="sr-only">{s.label}</span>}
    </span>
  );
}
