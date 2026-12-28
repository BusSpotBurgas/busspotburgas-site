"use client";

import { useEffect } from "react";

const KEY = "seen-photos";

/** 👁 Отбелязва, че снимката е отворена (след 2 секунди, веднъж от устройство). Числото го вижда само авторът. */
export function PhotoSeen({ id }: { id: string }) {
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const seen = JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[];
        if (seen.includes(id)) return;
        const { createClient } = await import("@/lib/supabase/client");
        const { error } = await createClient().rpc("track_view", { p_photo: id });
        if (!error) localStorage.setItem(KEY, JSON.stringify([...seen, id].slice(-600)));
      } catch {
        // само статистика
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [id]);
  return null;
}
