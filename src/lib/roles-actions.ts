"use server";

import { getCurrentUser } from "./auth";
import { isPerm } from "./perms";
import { createSessionClient } from "./supabase/server";

type R = { ok: true } | { error: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Само админ с вход с код. Базата пак проверява (RLS + is_admin()). */
async function admin() {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return null;
  return createSessionClient();
}

const cleanName = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
const cleanPerms = (p: unknown) => [...new Set((Array.isArray(p) ? p : []).map(String).filter(isPerm))];

export async function createRoleAction(name: string, perms: string[]): Promise<R> {
  const db = await admin();
  if (!db) return { error: "not_admin" };
  const n = cleanName(name);
  if (!n) return { error: "empty" };
  const { error } = await db.from("roles").insert({ name: n, perms: cleanPerms(perms) });
  return error ? { error: error.code === "23505" ? "exists" : "generic" } : { ok: true };
}

export async function updateRoleAction(id: number, name: string, perms: string[]): Promise<R> {
  const db = await admin();
  if (!db) return { error: "not_admin" };
  const n = cleanName(name);
  if (!Number.isInteger(id) || !n) return { error: "generic" };
  const { error } = await db.from("roles").update({ name: n, perms: cleanPerms(perms) }).eq("id", id);
  return error ? { error: error.code === "23505" ? "exists" : "generic" } : { ok: true };
}

export async function deleteRoleAction(id: number): Promise<R> {
  const db = await admin();
  if (!db) return { error: "not_admin" };
  if (!Number.isInteger(id)) return { error: "generic" };
  const { error } = await db.from("roles").delete().eq("id", id);
  return error ? { error: error.message.includes("cannot_delete_default") ? "default" : "generic" } : { ok: true };
}

export async function setDefaultRoleAction(id: number): Promise<R> {
  const db = await admin();
  if (!db) return { error: "not_admin" };
  const { data, error } = await db.rpc("admin_set_default_role", { p_role: id });
  return error || data !== "ok" ? { error: "generic" } : { ok: true };
}

export async function setUserRoleAction(userId: string, roleId: number): Promise<R> {
  const db = await admin();
  if (!db) return { error: "not_admin" };
  if (!UUID.test(userId) || !Number.isInteger(roleId)) return { error: "generic" };
  const { data, error } = await db.rpc("admin_set_user_role", { p_user: userId, p_role: roleId });
  return error || data !== "ok" ? { error: "generic" } : { ok: true };
}
