"use server";

import { getCurrentUser } from "./auth";
import { notifyUsers } from "./notify";
import { createAdminClient, createSessionClient } from "./supabase/server";

export type IdeaStatus = "new" | "planned" | "done" | "rejected";
const STATUSES: IdeaStatus[] = ["new", "planned", "done", "rejected"];
const clean = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Спотърът праща идея; двамата админи получават известие + push. */
export async function submitIdeaAction(text: string): Promise<{ ok: true } | { error: "login" | "short" | "rate_limit" | "generic" }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const t = clean(text, 500);
  if (t.length < 5) return { error: "short" };
  const db = await createSessionClient();
  const { error } = await db.from("ideas").insert({ user_id: user.id, text: t });
  if (error) return { error: error.message.includes("rate_limit") ? "rate_limit" : "generic" };
  const { data: admins } = await createAdminClient().from("profiles").select("id").eq("role", "admin");
  await notifyUsers(
    (admins ?? []).map((a) => a.id as string).filter((id) => id !== user.id),
    "idea_new",
    { text: t.slice(0, 120), author: user.profile.display_name ?? "spotter" }
  );
  return { ok: true };
}

/** Админът сменя статуса и (по желание) отговаря; авторът получава известие. */
export async function setIdeaStatusAction(id: number, status: IdeaStatus, note: string): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return { error: "not_admin" };
  if (!Number.isInteger(id) || !STATUSES.includes(status)) return { error: "bad" };
  const n = clean(note, 300) || null;
  const db = await createSessionClient();
  const { data, error } = await db.from("ideas").update({ status, admin_note: n }).eq("id", id).select("user_id,text").single();
  if (error || !data) return { error: "generic" };
  if (data.user_id && data.user_id !== user.id) {
    await notifyUsers([data.user_id as string], "idea_status", { text: String(data.text).slice(0, 80), status });
  }
  return { ok: true };
}

export async function deleteIdeaAction(id: number): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return { error: "not_admin" };
  const db = await createSessionClient();
  const { error } = await db.from("ideas").delete().eq("id", id);
  return error ? { error: "generic" } : { ok: true };
}
