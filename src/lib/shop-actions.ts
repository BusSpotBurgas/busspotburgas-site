"use server";

import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { getCurrentUser } from "./auth";
import { deliver } from "./notify";
import { announceSales } from "./sale-announce";
import { UUID_RE } from "./photo-shared";
import { SLOTS, type Slot } from "./shop";
import { createAdminClient, createSessionClient } from "./supabase/server";

type Err = "login" | "not_approved" | "unavailable" | "owned" | "no_coins" | "not_owned" | "not_earned" | "price_changed" | "generic";

/** Купува предмет; базата проверява монетите, наличността и дали вече го имаш. */
export async function buyItemAction(id: string, price: number): Promise<{ ok: true; coins: number } | { error: Err }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("buy_item", { p_item: String(id).slice(0, 40), p_max: price });
  if (error) {
    for (const k of ["not_approved", "unavailable", "owned", "no_coins", "price_changed"] as const) if (error.message.includes(k)) return { error: k };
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
export async function giftItemAction(id: string, to: string, note: string, price: number): Promise<{ ok: true; coins: number } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("gift_item", { p_item: String(id).slice(0, 40), p_to: to, p_note: String(note ?? "").slice(0, 200), p_max: price });
  if (error) {
    for (const k of ["self", "not_approved", "no_user", "unavailable", "has_it", "no_coins", "price_changed"]) if (error.message.includes(k)) return { error: k };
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

/** Push до много хора: на части, защото адресът на заявката към базата има граница */
const deliverMany = async (ids: string[], type: string, data: Parameters<typeof deliver>[2]) => {
  for (let i = 0; i < ids.length; i += 100) await deliver(ids.slice(i, i + 100), type, data).catch((e) => console.error("deliver:", e));
};
const TOOL_ERR = ["not_admin", "nobody", "twice", "bad_amount", "bad_code", "bad_max", "bad_date", "bad_percent", "code_exists", "unavailable"];
const toolErr = (m: string) => ({ error: TOOL_ERR.find((k) => m.includes(k)) ?? "generic" });
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** 🎁 Монети или предмет за всички одобрени спотъри. key пази от двойно раздаване. */
export async function adminAllAction(g: { coins: number; note: string; key: string } | { item: string; note: string }): Promise<{ ok: true; people: number } | { error: string }> {
  const user = await isAdmin();
  if (!user) return { error: "not_admin" };
  const db = await createSessionClient();
  const note = cut(g.note);
  if ("coins" in g) {
    if (!Number.isInteger(g.coins) || !UUID_RE.test(g.key)) return { error: "bad_amount" };
    const { data, error } = await db.rpc("admin_coins_all", { p_amount: g.coins, p_note: note, p_key: g.key });
    if (error) return toolErr(error.message);
    const ids = (data ?? []) as string[];
    after(() => deliverMany(ids, "coins", { count: g.coins, note }));
    revalidatePath("/[lang]/admin/shop", "page");
    return { ok: true, people: ids.length };
  }
  const id = String(g.item).slice(0, 40);
  const [{ data, error }, { data: it }] = await Promise.all([
    db.rpc("admin_gift_all", { p_item: id, p_note: note }),
    db.from("shop_items").select("name_bg").eq("id", id).maybeSingle(),
  ]);
  if (error) return toolErr(error.message);
  const ids = (data ?? []) as string[];
  after(() => deliverMany(ids, "gift", { author: user.profile.display_name ?? "админ", text: (it?.name_bg as string | undefined) ?? "предмет", note }));
  revalidatePath("/[lang]/admin/shop", "page");
  return { ok: true, people: ids.length };
}

/** 🎟 Нов код за награда */
export async function adminCodeAddAction(c: { code: string; amount: number; max: number | null; until: string }): Promise<{ ok: true } | { error: string }> {
  if (!(await isAdmin())) return { error: "not_admin" };
  if (!DAY.test(c.until)) return { error: "bad_date" };
  const db = await createSessionClient();
  const { error } = await db.rpc("admin_code_add", { p_code: String(c.code).slice(0, 60), p_amount: c.amount, p_max: c.max, p_until: c.until });
  if (error) return toolErr(error.message);
  revalidatePath("/[lang]/admin/shop", "page");
  return { ok: true };
}

export async function adminCodeStopAction(code: string): Promise<{ ok: true } | { error: string }> {
  if (!(await isAdmin())) return { error: "not_admin" };
  const db = await createSessionClient();
  const { error } = await db.rpc("admin_code_stop", { p_code: String(code).slice(0, 60) });
  if (error) return toolErr(error.message);
  revalidatePath("/[lang]/admin/shop", "page");
  return { ok: true };
}

/** 🏷 Намаление: items = null за целия магазин */
export async function adminSaleAddAction(s: { percent: number; from: string; until: string; items: string[] | null; announce: boolean }): Promise<{ ok: true } | { error: string }> {
  if (!(await isAdmin())) return { error: "not_admin" };
  if (!DAY.test(s.from) || !DAY.test(s.until)) return { error: "bad_date" };
  const db = await createSessionClient();
  const { data: id, error } = await db.rpc("admin_sale_add", { p_percent: s.percent, p_from: s.from, p_until: s.until, p_items: s.items?.slice(0, 200).map(String) ?? null, p_announce: Boolean(s.announce) });
  if (error) return toolErr(error.message);
  // Ако вече тече, обявява се веднага; ако е за по-късно, го прави задачата на всеки 15 минути (news.mts)
  if (s.announce) after(() => announceSales(createAdminClient(), Number(id)).catch((e) => console.error("announce sale:", e)));
  revalidatePath("/[lang]/admin/shop", "page");
  return { ok: true };
}

export async function adminSaleStopAction(id: number): Promise<{ ok: true } | { error: string }> {
  if (!(await isAdmin())) return { error: "not_admin" };
  const db = await createSessionClient();
  const { error } = await db.rpc("admin_sale_stop", { p_id: id });
  if (error) return toolErr(error.message);
  revalidatePath("/[lang]/admin/shop", "page");
  return { ok: true };
}

/** 🎟 Спотър въвежда код */
export async function redeemCodeAction(code: string): Promise<{ ok: true; coins: number; total: number } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("redeem_code", { p_code: String(code ?? "").slice(0, 60) });
  const r = data as { error?: string; coins?: number; total?: number } | null;
  if (error || !r) return { error: "generic" };
  if (r.error) return { error: r.error };
  revalidatePath("/[lang]/shop", "page");
  return { ok: true, coins: Number(r.coins), total: Number(r.total) };
}

/** 💝 Слага или маха предмет от желанията */
export async function wishAction(id: string, on: boolean): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { error } = await db.rpc("set_wish", { p_item: String(id).slice(0, 40), p_on: on });
  if (error) return { error: ["too_many", "owned", "not_approved", "unavailable"].find((k) => error.message.includes(k)) ?? "generic" };
  revalidatePath("/[lang]/shop", "page");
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
