"use server";

import { getCurrentUser } from "./auth";
import { notifyUsers } from "./notify";
import { mailNews } from "./notice-mails";
import { sendThreadMessageAction } from "./thread-actions";
import { createAdminClient, createSessionClient } from "./supabase/server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { logAdmin } from "./admin-log";

async function newsAdmin() {
  const user = await getCurrentUser();
  return user && user.profile.role === "admin" && user.aal === "aal2" ? user : null;
}

/** Насрочва новина до всички: ден и час по българско време, през 15 минути. */
export async function scheduleNewsAction(text: string, day: string, time: string, email = false): Promise<{ ok: true } | { error: string }> {
  const user = await newsAdmin();
  if (!user) return { error: "not_admin" };
  const clean = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (clean.length < 3) return { error: "empty" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^([01]\d|2[0-3]):(00|15|30|45)$/.test(time)) return { error: "time" };
  // София е +02:00 или +03:00: вярното е онова, при което часът там излиза същият
  const at = ["+02:00", "+03:00"].map((z) => new Date(`${day}T${time}:00${z}`)).find((d) => !isNaN(d.getTime()) && d.toLocaleTimeString("en-GB", { timeZone: "Europe/Sofia", hour: "2-digit", minute: "2-digit" }) === time);
  if (!at) return { error: "time" };
  if (at.getTime() <= Date.now()) return { error: "past" };
  if (at.getTime() > Date.now() + 366 * 864e5) return { error: "time" };
  const db = await createSessionClient();
  const { error } = await db.from("scheduled_news").insert({ text: clean, send_at: at.toISOString(), created_by: user.id, email: email === true });
  if (error) return { error: "generic" };
  revalidatePath("/[lang]/admin/news", "page");
  return { ok: true };
}

/** Спира насрочена новина, докато още чака. */
export async function cancelNewsAction(id: number): Promise<{ ok: true } | { error: string }> {
  if (!(await newsAdmin())) return { error: "not_admin" };
  const db = await createSessionClient();
  const { data, error } = await db.from("scheduled_news").update({ status: "cancelled" }).eq("id", id).eq("status", "waiting").select("id");
  if (error || !data?.length) return { error: "generic" };
  revalidatePath("/[lang]/admin/news", "page");
  return { ok: true };
}

/** Проба: същото известие, но само до админа, който го пише. Връща на колко негови устройства е пратено. */
export async function testNewsAction(text: string, personal: boolean): Promise<{ ok: true; devices: number } | { error: string }> {
  const user = await newsAdmin();
  if (!user) return { error: "not_admin" };
  const clean = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, personal ? 140 : 300); // личните съобщения отиват на телефона до 140 знака
  if (clean.length < 3) return { error: "empty" };
  const { count } = await createAdminClient().from("push_subscriptions").select("id", { count: "exact" }).eq("user_id", user.id).limit(1);
  await notifyUsers([user.id], "news_test", personal ? { text: clean, role: "message" } : { text: clean });
  return { ok: true, devices: count ?? 0 };
}

/** Админът изпраща новина до всички (или лично съобщение до един спотър): известие в сайта + push на телефона, а новината по избор и на имейл. */
export async function sendNewsAction(text: string, to?: string, email = false): Promise<{ ok: true; count: number } | { error: string }> {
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
  if (email === true) after(() => mailNews(createAdminClient(), clean).catch((e) => console.error("news mail:", e)));
  revalidatePath("/[lang]/admin/news", "page");
  await logAdmin({ id: user.id, name: user.profile.display_name }, "news", { table: "notifications" }, { text: clean, count: ids.length });
  return { ok: true, count: ids.length };
}
