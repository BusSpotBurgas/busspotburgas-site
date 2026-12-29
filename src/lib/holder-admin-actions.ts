"use server";

import { after } from "next/server";
import { mailWelcome } from "./notice-mails";
import { updateTag } from "next/cache";
import { getCurrentUser } from "./auth";
import { createAdminClient, createSessionClient } from "./supabase/server";
import { logAdmin } from "./admin-log";

type R = { ok: true } | { error: string };
const FLEET_RE = /^[0-9A-Za-z-]{1,10}$/;
const UUID_RE = /^[0-9a-f-]{36}$/i;

async function adminDb() {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return null;
  return createSessionClient();
}

function refresh(fleet: string) {
  updateTag(`vehicle:${fleet}`);
  updateTag("fleet");
}

/** Админът слага/сменя титуляр: собственик или ортак (може да има няколко собственика). Базата проверява пак. */
export async function adminSetHolderAction(fleet: string, userId: string, role: "owner" | "partner"): Promise<R> {
  if (!FLEET_RE.test(fleet) || !UUID_RE.test(userId) || !["owner", "partner"].includes(role)) return { error: "bad" };
  const db = await adminDb();
  if (!db) return { error: "not_admin" };
  const { data, error } = await db.rpc("admin_set_holder", { p_fleet_number: fleet, p_user: userId, p_role: role });
  if (error || data !== "ok") return { error: "generic" };
  refresh(fleet);
  return { ok: true };
}

/** Админът маха титуляр от колата. */
export async function adminRemoveHolderAction(fleet: string, userId: string): Promise<R> {
  if (!FLEET_RE.test(fleet) || !UUID_RE.test(userId)) return { error: "bad" };
  const db = await adminDb();
  if (!db) return { error: "not_admin" };
  const { data, error } = await db.rpc("admin_remove_holder", { p_fleet_number: fleet, p_user: userId });
  if (error || data !== "ok") return { error: "generic" };
  refresh(fleet);
  return { ok: true };
}

/** Админът одобрява профил (тогава спотърът може да избира титуляри) или маха одобрението. */
export async function adminApproveUserAction(userId: string, ok: boolean): Promise<R> {
  if (!UUID_RE.test(userId)) return { error: "bad" };
  const db = await adminDb();
  if (!db) return { error: "not_admin" };
  const { data, error } = await db.rpc("admin_approve_user", { p_user: userId, p_ok: ok });
  if (error || data !== "ok") return { error: "generic" };
  if (ok) after(() => mailWelcome(createAdminClient(), userId).catch((e) => console.error("welcome mail:", e)));
  updateTag("spotters");
  return { ok: true };
}

/** Админът трие профил на спотър (не и на админ). Снимките остават като „Бивш спотър“. */
export async function adminDeleteUserAction(userId: string): Promise<R> {
  if (!UUID_RE.test(userId)) return { error: "bad" };
  const db = await adminDb();
  if (!db) return { error: "not_admin" };
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("role,display_name,city").eq("id", userId).maybeSingle();
  if (!p) return { error: "not_found" };
  if (p.role === "admin") return { error: "is_admin" };
  // Снимката на профила
  const { data: files } = await admin.storage.from("avatars").list(userId);
  if (files?.length) await admin.storage.from("avatars").remove(files.map((x) => `${userId}/${x.name}`));
  const { data: au } = await admin.auth.admin.getUserById(userId);
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { error: "generic" };
  const me = await getCurrentUser();
  if (me) await logAdmin({ id: me.id, name: me.profile.display_name }, "delete_user", { table: "profiles", id: userId }, { about: { name: p.display_name, city: p.city, email: au.user?.email ?? null } });
  updateTag("spotters");
  updateTag("fleet");
  updateTag("photos");
  return { ok: true };
}

/**
 * Админът спира качването на снимки за спотър: за 1 ден, 7 дни, до второ нареждане (days = 0)
 * или го пуска отново (days = null). Спотърът получава известие.
 */
export async function adminSetUploadBanAction(userId: string, days: 1 | 7 | 0 | null): Promise<R> {
  if (!UUID_RE.test(userId) || ![1, 7, 0, null].includes(days)) return { error: "bad" };
  const db = await adminDb();
  if (!db) return { error: "not_admin" };
  const until = days === null ? null : days === 0 ? "infinity" : new Date(Date.now() + days * 864e5).toISOString();
  const { data, error } = await db.rpc("admin_set_upload_ban", { p_user: userId, p_until: until });
  if (error || data !== "ok") return { error: data === "is_admin" ? "is_admin" : "generic" };
  const { notifyUsers } = await import("./notify");
  await notifyUsers([userId], days === null ? "upload_unbanned" : "upload_banned", days === null ? {} : { text: days === 0 ? "∞" : until ?? "" });
  return { ok: true };
}
