"use server";

import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { getCurrentUser } from "./auth";
import { deliver } from "./notify";
import { UUID_RE } from "./photo-shared";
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

/** Подарява предмет на друг спотър – плащаш ти, той получава известие. */
export async function giftItemAction(id: string, to: string, note: string): Promise<{ ok: true; coins: number } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("gift_item", { p_item: String(id).slice(0, 40), p_to: to, p_note: String(note ?? "").slice(0, 200) });
  if (error) {
    for (const k of ["self", "not_approved", "no_user", "unavailable", "has_it", "no_coins"]) if (error.message.includes(k)) return { error: k };
    return { error: "generic" };
  }
  revalidatePath("/[lang]/shop", "page");
  return { ok: true, coins: Number(data ?? 0) };
}

const isAdmin = async () => {
  const user = await getCurrentUser();
  return user && user.profile.role === "admin" && user.aal === "aal2" ? user : null;
};
const cut = (s: string) => String(s ?? "").trim().slice(0, 200);
const ADMIN_ERR = ["not_admin", "self", "no_user", "no_coins", "bad_amount", "has_it", "unavailable"];

/** 🪙 Админ дава (+) или маха (−) монети. Само за магазина: точките и рангът не се пипат. */
export async function adminCoinsAction(to: string, amount: number, note: string): Promise<{ ok: true; coins: number } | { error: string }> {
  if (!(await isAdmin())) return { error: "not_admin" };
  if (!UUID_RE.test(to)) return { error: "no_user" };
  if (!Number.isInteger(amount) || !amount || Math.abs(amount) > 100000) return { error: "bad_amount" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("admin_coins", { p_to: to, p_amount: amount, p_note: cut(note) });
  if (error) return { error: ADMIN_ERR.find((k) => error.message.includes(k)) ?? "generic" };
  after(() => deliver([to], "coins", { count: amount, note: cut(note) })); // базата вече е записала известието, тук е само push
  revalidatePath("/[lang]/admin/shop", "page");
  return { ok: true, coins: Number(data ?? 0) };
}

/** 🎁 Админ подарява предмет безплатно */
export async function adminGiftAction(id: string, to: string, note: string): Promise<{ ok: true } | { error: string }> {
  const user = await isAdmin();
  if (!user) return { error: "not_admin" };
  if (!UUID_RE.test(to)) return { error: "no_user" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("admin_gift_item", { p_item: String(id).slice(0, 40), p_to: to, p_note: cut(note) });
  if (error) return { error: ADMIN_ERR.find((k) => error.message.includes(k)) ?? "generic" };
  after(() => deliver([to], "gift", { author: user.profile.display_name ?? "админ", text: String(data ?? ""), note: cut(note) }));
  revalidatePath("/[lang]/admin/shop", "page");
  return { ok: true };
}

/** Отваря дневното сандъче (веднъж на ден). */
export async function openChestAction(): Promise<{ ok: true; coins: number; item: string | null; total: number } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("open_chest");
  if (error) {
    for (const k of ["opened", "not_approved"]) if (error.message.includes(k)) return { error: k };
    return { error: "generic" };
  }
  const r = data as { coins: number; item: string | null; total: number };
  revalidatePath("/[lang]/shop", "page");
  return { ok: true, coins: r.coins, item: r.item, total: r.total };
}
