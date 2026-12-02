"use server";

import { getCurrentUser } from "./auth";
import { notifyUsers } from "./notify";
import { sendThreadMessageAction } from "./thread-actions";
import { createAdminClient } from "./supabase/server";
import { logAdmin } from "./admin-log";

/** Админът изпраща новина до всички (или лично съобщение до един спотър): известие в сайта + push на телефона. */
export async function sendNewsAction(text: string, to?: string): Promise<{ ok: true; count: number } | { error: string }> {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return { error: "not_admin" };
  const clean = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (clean.length < 3) return { error: "empty" };
  // Секретният ключ – само след проверката за админ
  if (to) {
    // Лично съобщение до един спотър
    if (!/^[0-9a-f-]{36}$/i.test(to)) return { error: "bad_user" };
    const { data: one } = await createAdminClient().from("profiles").select("id").eq("id", to).maybeSingle();
    if (!one) return { error: "bad_user" };
    // Отива в разговора с админа – спотърът може да отговори
    const r = await sendThreadMessageAction(clean, to);
    return "ok" in r ? { ok: true, count: 1 } : { error: r.error };
  }
  const { data } = await createAdminClient().from("profiles").select("id");
  const ids = (data ?? []).map((p) => p.id as string);
  await notifyUsers(ids, "news", { text: clean });
  await logAdmin({ id: user.id, name: user.profile.display_name }, "news", { table: "notifications" }, { text: clean, count: ids.length });
  return { ok: true, count: ids.length };
}
