"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "./auth";
import { createSessionClient } from "./supabase/server";

type R = { ok: true } | { error: "login" | "bus" | "short" | "too_many" | "duplicate" | "not_approved" | "generic" };

/** Нова заявка за снимка на кола (най-много 3 отворени на спотър). */
export async function createRequestAction(fleet: string, text: string): Promise<R> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const t = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (t.length < 3) return { error: "short" };
  const db = await createSessionClient();
  const { data: v } = await db.from("vehicles").select("id").eq("fleet_number", String(fleet ?? "").trim()).maybeSingle();
  if (!v) return { error: "bus" };
  const { error } = await db.from("photo_requests").insert({ vehicle_id: v.id, user_id: user.id, text: t });
  if (error) {
    for (const k of ["too_many", "duplicate", "not_approved"] as const) if (error.message.includes(k)) return { error: k };
    return { error: "generic" };
  }
  revalidatePath("/[lang]/requests", "page");
  return { ok: true };
}

/** Авторът (или админ) отказва заявката. */
export async function cancelRequestAction(id: number): Promise<R> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { data, error } = await db.from("photo_requests").update({ status: "cancelled" }).eq("id", id).eq("status", "open").select("id");
  if (error || !data?.length) return { error: "generic" };
  revalidatePath("/[lang]/requests", "page");
  return { ok: true };
}
