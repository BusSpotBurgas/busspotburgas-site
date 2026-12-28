"use client";

import { useEffect, useSyncExternalStore } from "react";
import { seenInfo } from "@/lib/seen";

const MIN_GAP = 2 * 60 * 1000; // базата и без това пише най-много веднъж на 2 мин
let last = 0;

/** Направо от браузъра към базата – така не минава през нашия сървър и не задържа кликовете. */
async function touchSeen() {
  const now = Date.now();
  if (document.visibilityState !== "visible" || now - last < MIN_GAP) return;
  last = now;
  try {
    const { createClient } = await import("@/lib/supabase/client"); // след като страницата е готова
    const db = createClient();
    const { data } = await db.auth.getSession();
    if (data.session) await db.rpc("touch_seen");
    else last = 0; // още не е влязъл – пробва пак при следващото отваряне
  } catch {
    // не е важно, ако не стане
  }
}

/** Пинг „тук съм“ – при отваряне и на всеки 4 минути, докато страницата е видима. */
export function Presence() {
  useEffect(() => {
    const ping = () => void touchSeen();
    const first = setTimeout(ping, 3000); // първо страницата, после „тук съм“
    const id = setInterval(ping, 4 * 60 * 1000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);
  return null;
}

const never = () => () => {};

/** Зелена точка „На линия“ или сив текст „Видян преди…“. */
export function SeenBadge({ iso, lang, compact = false }: { iso: string | null | undefined; lang: string; compact?: boolean }) {
  // „На линия“ зависи от часа: ако изтече между сървъра и телефона, страницата не съвпада (грешка #418).
  // Затова самата точка се слага чак на телефона.
  const onPhone = useSyncExternalStore(never, () => true, () => false);
  if (compact && !onPhone) return null;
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
