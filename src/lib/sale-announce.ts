// 🏷 Обявява намаление: камбанка + телефон (push) + имейл. Вика се от сайта и от netlify/functions/news.mts,
// затова е без „server-only“ и получава готова връзка със секретния ключ.
import type { SupabaseClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import * as webpush from "web-push";
import { layout, SITE } from "./mail-layout";
import { notifHref, notifText, type NotifData } from "./notif-text";
import { VAPID_PUBLIC_KEY } from "./push-public";
import { titleText } from "./shop";

type L = "bg" | "en";
type Sale = { id: number; item_ids: string[] | null; percent: number; ends_at: string };
type Item = { id: string; kind: string; name_bg: string; name_en: string; price: number };

/** „Морска“, „Златна“ и още 3 */
export function saleNames(names: string[], l: L) {
  const [a, b] = l === "bg" ? ["„", "“"] : ["“", "”"];
  const more = names.length - 2;
  return names.slice(0, 2).map((n) => `${a}${n}${b}`).join(", ") + (more > 0 ? (l === "bg" ? ` и още ${more}` : ` and ${more} more`) : "");
}

const cut = (price: number, percent: number) => Math.ceil((price * (100 - percent)) / 100);

export function saleMail(sale: Sale, items: Item[], data: NotifData, l: L) {
  const name = (i: Item) => (i.kind === "title" ? titleText(i.id, l) : l === "bg" ? i.name_bg : i.name_en);
  const title = l === "bg" ? `🏷 Намаление -${sale.percent}% в магазина` : `🏷 ${sale.percent}% off in the shop`;
  const day = new Date(`${data.ref}T12:00:00Z`).toLocaleDateString(l === "bg" ? "bg-BG" : "en-GB", { day: "numeric", month: "long" });
  const lines = [
    ...(sale.item_ids
      ? [
          ...items.slice(0, 8).map((i) => (l === "bg" ? `${name(i)}: ${cut(i.price, sale.percent)} монети вместо ${i.price}` : `${name(i)}: ${cut(i.price, sale.percent)} coins instead of ${i.price}`)),
          ...(items.length > 8 ? [l === "bg" ? `и още ${items.length - 8} предмета` : `and ${items.length - 8} more items`] : []),
        ]
      : [l === "bg" ? "Важи за целия магазин." : "It covers the whole shop."]),
    l === "bg" ? `Важи до ${day} включително. Плаща се с монети от сайта, не с истински пари.` : `Until ${day} inclusive. You pay with site coins, not real money.`,
  ];
  const href = `${SITE}${notifHref("sale", data, l)}`;
  const footer = l === "bg" ? "Можеш да спреш тези имейли от Настройки → Имейли." : "You can turn off these emails in Settings → Emails.";
  return {
    subject: `${title} · busspotburgas`,
    html: layout({ title, lines, button: { label: l === "bg" ? "Към магазина" : "To the shop", href }, footer }),
    text: [title, ...lines, href, "", footer, `${SITE}/${l}/settings`].join("\n"),
  };
}

export async function announceSales(db: SupabaseClient, id?: number) {
  const { data: sales, error } = await db.rpc("claim_sales", { p_id: id ?? null });
  if (error) throw new Error(error.message);
  for (const sale of (sales ?? []) as Sale[]) await announce(db, sale);
}

async function announce(db: SupabaseClient, sale: Sale) {
  const [{ data: found }, { data: profiles, error }] = await Promise.all([
    sale.item_ids ? db.from("shop_items").select("id,kind,name_bg,name_en,price").in("id", sale.item_ids).order("sort") : Promise.resolve({ data: [] }),
    db.from("profiles").select("id,locale,email_prefs,approved,role").not("display_name", "is", null).limit(5000),
  ]);
  if (error) throw new Error(error.message);
  const items = (found ?? []) as Item[];
  const people = ((profiles ?? []) as { id: string; locale: string | null; email_prefs: Record<string, boolean> | null; approved: boolean; role: string }[]).filter((p) => p.approved || p.role === "admin");
  if (!people.length) return;
  const names = (l: L) => saleNames(items.map((i) => (i.kind === "title" ? titleText(i.id, l) : l === "bg" ? i.name_bg : i.name_en)), l);
  // последният ден по българско време
  const ref = new Date(Date.parse(sale.ends_at) - 1000).toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" });
  const data: NotifData = { count: sale.percent, ref, text: names("bg"), note: names("en") };

  const { error: e1 } = await db.from("notifications").insert(people.map((p) => ({ user_id: p.id, type: "sale", data })));
  if (e1) console.error("sale notifications:", e1.message);

  const lang = new Map(people.map((p) => [p.id, (p.locale === "en" ? "en" : "bg") as L]));
  await Promise.all([push(db, lang, data), mail(db, people, lang, sale, items, data)]);
}

async function push(db: SupabaseClient, lang: Map<string, L>, data: NotifData) {
  const secret = process.env.VAPID_PRIVATE_KEY;
  if (!secret) return;
  webpush.setVapidDetails("mailto:busspotburgas@gmail.com", VAPID_PUBLIC_KEY, secret);
  const [{ data: subs }, { data: unread }] = await Promise.all([
    db.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").limit(5000),
    db.rpc("unread_counts", { p_ids: [...lang.keys()] }),
  ]);
  const badge = new Map(((unread ?? []) as { user_id: string; n: number }[]).map((x) => [x.user_id, x.n]));
  await Promise.all(
    (subs ?? []).map(async (s) => {
      const l = lang.get(s.user_id as string);
      if (!l) return;
      const payload = JSON.stringify({ title: "busspotburgas", body: notifText("sale", data, l), url: notifHref("sale", data, l), badge: badge.get(s.user_id as string) });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
      }
    })
  );
}

async function mail(db: SupabaseClient, people: { id: string; email_prefs: Record<string, boolean> | null }[], lang: Map<string, L>, sale: Sale, items: Item[], data: NotifData) {
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!pass) return;
  const user = process.env.GMAIL_USER ?? "busspotburgas@gmail.com";
  const wants = new Set(people.filter((p) => p.email_prefs?.sales !== false).map((p) => p.id));
  const to: { email: string; l: L }[] = [];
  for (let page = 1; page <= 10; page++) {
    const { data: list, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    for (const u of list.users) if (u.email && u.email_confirmed_at && wants.has(u.id)) to.push({ email: u.email, l: lang.get(u.id) ?? "bg" });
    if (list.users.length < 1000) break;
  }
  const texts = { bg: saleMail(sale, items, data, "bg"), en: saleMail(sale, items, data, "en") };
  // няколко писма едновременно, за да стигне времето на Netlify; всяко е отделно и никой не вижда чужд адрес
  const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, pool: true, maxConnections: 4, auth: { user, pass } });
  const done = await Promise.allSettled(
    to.map((x) => transport.sendMail({ from: `"busspotburgas" <${user}>`, to: x.email, ...texts[x.l], headers: { "List-Unsubscribe": `<${SITE}/${x.l}/settings>` } }))
  );
  transport.close();
  const failed = done.filter((d) => d.status === "rejected").length;
  if (failed) console.error(`sale mail: ${failed} от ${to.length} не тръгнаха`);
}
