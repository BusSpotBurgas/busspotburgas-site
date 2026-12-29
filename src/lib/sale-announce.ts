// 🏷 Намаленията: обявяване (камбанка + телефон + имейл), 💝 лично писмо за желание и ⏳ напомняне в последния ден.
// Вика се от сайта и от netlify/functions/news.mts, затова е без „server-only“.
import type { SupabaseClient } from "@supabase/supabase-js";
import { approvedPeople, mailEach, pushEach, type L, type Mail, type Person } from "./broadcast";
import { layout, SITE } from "./mail-layout";
import { notifHref, notifText, type NotifData } from "./notif-text";
import { titleText } from "./shop";

type Sale = { id: number; item_ids: string[] | null; percent: number; ends_at: string };
export type SaleItem = { id: string; kind: string; name_bg: string; name_en: string; price: number; now: number };

const nameOf = (i: SaleItem, l: L) => (i.kind === "title" && titleText(i.id, l)) || (l === "bg" ? i.name_bg : i.name_en);

/** „Морска“, „Златна“ и още 3 */
export function saleNames(names: string[], l: L) {
  const [a, b] = l === "bg" ? ["„", "“"] : ["“", "”"];
  const more = names.length - 2;
  return names.slice(0, 2).map((n) => `${a}${n}${b}`).join(", ") + (more > 0 ? (l === "bg" ? ` и още ${more}` : ` and ${more} more`) : "");
}

const priceLine = (i: SaleItem, l: L) => (l === "bg" ? `${nameOf(i, l)}: ${i.now} монети вместо ${i.price}` : `${nameOf(i, l)}: ${i.now} coins instead of ${i.price}`);

function mailOf(title: string, lines: string[], ref: string, l: L): Mail {
  const day = new Date(`${ref}T12:00:00Z`).toLocaleDateString(l === "bg" ? "bg-BG" : "en-GB", { day: "numeric", month: "long" });
  const all = [...lines, l === "bg" ? `Важи до ${day} включително. Плаща се с монети от сайта, не с истински пари.` : `Until ${day} inclusive. You pay with site coins, not real money.`];
  const href = `${SITE}${notifHref("sale", {}, l)}`;
  const footer = l === "bg" ? "Можеш да спреш тези имейли от Настройки → Имейли." : "You can turn off these emails in Settings → Emails.";
  return {
    subject: `${title} · busspotburgas`,
    html: layout({ title, lines: all, button: { label: l === "bg" ? "Към магазина" : "To the shop", href }, footer }),
    text: [title, ...all, href, "", footer, `${SITE}/${l}/settings`].join("\n"),
  };
}

const whole = (l: L) => (l === "bg" ? "Важи за целия магазин." : "It covers the whole shop.");

export function saleMail(sale: Sale, items: SaleItem[], ref: string, l: L): Mail {
  const lines = sale.item_ids
    ? [...items.slice(0, 8).map((i) => priceLine(i, l)), ...(items.length > 8 ? [l === "bg" ? `и още ${items.length - 8} предмета` : `and ${items.length - 8} more items`] : [])]
    : [whole(l)];
  return mailOf(l === "bg" ? `🏷 Намаление -${sale.percent}% в магазина` : `🏷 ${sale.percent}% off in the shop`, lines, ref, l);
}

export function wishMail(sale: Sale, wished: SaleItem[], ref: string, l: L): Mail {
  const title = l === "bg" ? (wished.length > 1 ? "💝 Твои желания са намалени" : "💝 Желанието ти е намалено") : wished.length > 1 ? "💝 Items you want are on sale" : "💝 An item you want is on sale";
  return mailOf(title, [...wished.map((i) => priceLine(i, l)), ...(sale.item_ids ? [] : [whole(l)])], ref, l);
}

export async function announceSales(db: SupabaseClient, id?: number) {
  const { data: sales, error } = await db.rpc("claim_sales", { p_id: id ?? null });
  if (error) throw new Error(error.message);
  for (const sale of (sales ?? []) as Sale[]) await announce(db, sale);
}

async function announce(db: SupabaseClient, sale: Sale) {
  const [people, itemsQ, pricesQ, wishQ] = await Promise.all([
    approvedPeople(db),
    db.from("shop_items").select("id,kind,name_bg,name_en,price,season,sale_from,sale_until").eq("active", true).gt("price", 0).order("sort").limit(1000),
    db.rpc("shop_sale_prices"),
    db.from("shop_wishes").select("user_id,item_id").order("created_at").limit(10000),
  ]);
  if (!people.length) return;
  for (const q of [itemsQ, pricesQ, wishQ]) if (q.error) console.error("sale data:", q.error.message);
  const now = Date.now();
  // цената, която човек ще види: ако две намаления се застъпват, важи по-голямото
  const price = new Map(((pricesQ.data ?? []) as { item_id: string; sale_price: number }[]).map((x) => [x.item_id, x.sale_price]));
  const items = ((itemsQ.data ?? []) as (SaleItem & { season: string | null; sale_from: string | null; sale_until: string | null })[])
    .filter((i) => !sale.item_ids || sale.item_ids.includes(i.id))
    .filter((i) => i.season !== "admin" && (!i.sale_from || Date.parse(i.sale_from) <= now) && (!i.sale_until || Date.parse(i.sale_until) > now))
    .map((i) => ({ ...i, now: price.get(i.id) ?? Math.ceil((i.price * (100 - sale.percent)) / 100) }));
  const byId = new Map(items.map((i) => [i.id, i]));
  const wishes = new Map<string, SaleItem[]>();
  for (const w of (wishQ.data ?? []) as { user_id: string; item_id: string }[]) {
    const i = byId.get(w.item_id);
    if (i) wishes.set(w.user_id, [...(wishes.get(w.user_id) ?? []), i]);
  }

  // последният ден по българско време
  const ref = new Date(Date.parse(sale.ends_at) - 1000).toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" });
  const listed = sale.item_ids ? items : [];
  const common: NotifData = { count: sale.percent, ref, text: saleNames(listed.map((i) => nameOf(i, "bg")), "bg"), note: saleNames(listed.map((i) => nameOf(i, "en")), "en") };
  // Който има намалено желание, получава личното съобщение вместо общото, а не и двете
  const notice = (p: Person): { type: string; data: NotifData } => {
    const mine = wishes.get(p.id);
    if (!mine) return { type: "sale", data: common };
    return { type: "sale_wish", data: { text: nameOf(mine[0], "bg"), note: nameOf(mine[0], "en"), price: mine[0].now, was: mine[0].price, items: mine.length, ref } };
  };
  const rows = people.map((p) => ({ p, ...notice(p) }));
  const { error } = await db.from("notifications").insert(rows.map((r) => ({ user_id: r.p.id, type: r.type, data: r.data })));
  if (error) console.error("sale notifications:", error.message);

  const mails = { bg: saleMail(sale, items, ref, "bg"), en: saleMail(sale, items, ref, "en") };
  await Promise.all([
    pushEach(db, new Map(rows.map((r) => [r.p.id, { body: notifText(r.type, r.data, r.p.l), url: notifHref(r.type, r.data, r.p.l) }]))),
    mailEach(db, new Map(people.filter((p) => p.prefs.sales !== false).map((p) => [p.id, wishes.has(p.id) ? wishMail(sale, wishes.get(p.id)!, ref, p.l) : mails[p.l]]))),
  ]);
}

/** ⏳ Базата избира кой да получи напомнянето и го записва в камбанката; тук отива и на телефона. */
export async function remindSales(db: SupabaseClient) {
  const { data, error } = await db.rpc("claim_sale_reminders");
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { user_id: string; percent: number; items: number }[];
  if (!rows.length) return;
  const lang = new Map((await approvedPeople(db)).map((p) => [p.id, p.l]));
  await pushEach(
    db,
    new Map(
      rows.map((r) => {
        const l = lang.get(r.user_id) ?? "bg";
        const d: NotifData = { count: r.percent, items: r.items };
        return [r.user_id, { body: notifText("sale_end", d, l), url: notifHref("sale_end", d, l) }];
      })
    )
  );
}
