"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "./auth";
import { createSessionClient } from "./supabase/server";

/** 📌 Закачи / откачи снимка във витрината на профила (до 3) */
export async function pinPhotoAction(id: string, on: boolean): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { error } = await db.rpc("pin_photo", { p_photo: id, p_on: on });
  if (error) return { error: error.message.includes("full") ? "full" : error.message.includes("not_yours") ? "not_yours" : "generic" };
  revalidatePath(`/[lang]/spotter/${user.id}`, "page");
  revalidatePath("/[lang]/me", "page");
  return { ok: true };
}

/** 🏅 Глас за снимка на седмицата */
export async function votePotwAction(id: string): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { error } = await db.rpc("vote_potw", { p_photo: id });
  if (error) {
    for (const k of ["own", "not_candidate", "not_approved"]) if (error.message.includes(k)) return { error: k };
    return { error: "generic" };
  }
  revalidatePath("/[lang]/week", "page");
  return { ok: true };
}
