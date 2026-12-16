"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "./auth";
import { createSessionClient } from "./supabase/server";

export async function votePollAction(id: number, choice: number): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { error } = await db.rpc("vote_poll", { p_poll: id, p_choice: choice });
  if (error) {
    for (const k of ["closed", "not_approved", "bad_choice"]) if (error.message.includes(k)) return { error: k };
    return { error: "generic" };
  }
  revalidatePath("/[lang]/polls", "page");
  revalidatePath("/[lang]", "page");
  return { ok: true };
}

async function admin() {
  const u = await getCurrentUser();
  return u && u.profile.role === "admin" && u.aal === "aal2" ? u : null;
}

export async function createPollAction(question: string, options: string[], days: number): Promise<{ ok: true } | { error: string }> {
  if (!(await admin())) return { error: "not_admin" };
  const q = String(question ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const opts = (options ?? []).map((o) => String(o).replace(/\s+/g, " ").trim().slice(0, 80)).filter(Boolean).slice(0, 6);
  if (q.length < 3) return { error: "question" };
  if (opts.length < 2) return { error: "options" };
  const d = Math.max(1, Math.min(60, Math.round(Number(days) || 7)));
  const db = await createSessionClient();
  const { error } = await db.from("polls").insert({ question: q, options: opts, ends_at: new Date(Date.now() + d * 864e5).toISOString() });
  if (error) return { error: "generic" };
  revalidatePath("/[lang]/admin/polls", "page");
  return { ok: true };
}

export async function closePollAction(id: number): Promise<{ ok: true } | { error: string }> {
  if (!(await admin())) return { error: "not_admin" };
  const db = await createSessionClient();
  const { error } = await db.from("polls").update({ ends_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: "generic" };
  revalidatePath("/[lang]/admin/polls", "page");
  return { ok: true };
}

export async function deletePollAction(id: number): Promise<{ ok: true } | { error: string }> {
  if (!(await admin())) return { error: "not_admin" };
  const db = await createSessionClient();
  const { error } = await db.from("polls").delete().eq("id", id);
  if (error) return { error: "generic" };
  revalidatePath("/[lang]/admin/polls", "page");
  return { ok: true };
}
