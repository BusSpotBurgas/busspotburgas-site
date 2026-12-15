"use server";

import { createSessionClient } from "./supabase/server";

/** Отбелязва, че влезлият спотър е в сайта (базата пише най-много веднъж на 2 мин). */
export async function touchSeenAction(): Promise<void> {
  try {
    const db = await createSessionClient();
    const { data } = await db.auth.getUser();
    if (data.user) await db.rpc("touch_seen");
  } catch {
    // не е важно, ако не стане
  }
}
