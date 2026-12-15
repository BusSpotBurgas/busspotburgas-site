"use server";

import { revalidatePath, updateTag } from "next/cache";
import { getCurrentUser } from "./auth";
import { SLOTS, type Slot } from "./shop";
import { createSessionClient } from "./supabase/server";

type Err = "login" | "not_approved" | "unavailable" | "owned" | "no_coins" | "not_owned" | "not_earned" | "generic";

/** Купува предмет; базата проверява монетите, наличността и дали вече го имаш. */
export async function buyItemAction(id: string): Promise<{ ok: true; coins: number } | { error: Err }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("buy_item", { p_item: String(id).slice(0, 40) });
  if (error) {
    for (const k of ["not_approved", "unavailable", "owned", "no_coins"] as const) if (error.message.includes(k)) return { error: k };
    return { error: "generic" };
  }
  revalidatePath("/[lang]/shop", "page");
  return { ok: true, coins: Number(data ?? 0) };
}

/** Слага (или сваля с null) предмет на място: рамка, име, корица, титла, значка. */
export async function equipAction(slot: Slot, id: string | null): Promise<{ ok: true } | { error: Err }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (!SLOTS.includes(slot)) return { error: "generic" };
  const db = await createSessionClient();
  const { error } = await db.rpc("equip_item", { p_slot: slot, p_item: id });
  if (error) {
    for (const k of ["not_owned", "not_earned"] as const) if (error.message.includes(k)) return { error: k };
    return { error: "generic" };
  }
  updateTag("cosmetics");
  revalidatePath("/[lang]/shop", "page");
  return { ok: true };
}
