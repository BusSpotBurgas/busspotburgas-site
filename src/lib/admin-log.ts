import "server-only";

import { createAdminClient } from "./supabase/server";

/**
 * Запис в дневника на админите за действия, които базата сама не вижда кой ги прави
 * (направени със секретния ключ: изтриване на профил, новина до всички, вход в профила…).
 * Промените през нормалния вход на админа базата записва сама (тригер zz_admin_log).
 * Никога не чупи самото действие – при грешка само пише в лога на сървъра.
 */
export async function logAdmin(
  admin: { id: string; name?: string | null },
  action: string,
  target?: { table?: string; id?: string | null },
  details: Record<string, unknown> = {}
) {
  try {
    const db = createAdminClient();
    let name = admin.name ?? null;
    if (!name) {
      const { data } = await db.from("profiles").select("display_name").eq("id", admin.id).maybeSingle();
      name = (data?.display_name as string | null) ?? null;
    }
    await db.from("admin_log").insert({
      admin_id: admin.id,
      admin_name: name,
      action,
      target_table: target?.table ?? null,
      target_id: target?.id ?? null,
      details,
    });
  } catch (e) {
    console.error("admin log:", e);
  }
}

/** Вход в профил: записваме само ако е админ. */
export async function logAdminLogin(uid: string, method: "password" | "google") {
  try {
    const { data } = await createAdminClient().from("profiles").select("role,display_name").eq("id", uid).maybeSingle();
    if (data?.role !== "admin") return;
    await logAdmin({ id: uid, name: data.display_name as string | null }, "login", undefined, { method });
  } catch (e) {
    console.error("admin login log:", e);
  }
}
