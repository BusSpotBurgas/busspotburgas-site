// На всеки 15 минути: насрочените новини, чийто час е дошъл, намаленията, които започват, и последните места на колите в София (за картата).
// Базата (send_due_news) записва известията в камбанката точно веднъж; тук се пращат и на телефоните (push), а ако е избрано – и на имейл.
import type { Config } from "@netlify/functions";
import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";
import { VAPID_PUBLIC_KEY } from "../../src/lib/push-public";
import { mailNews } from "../../src/lib/notice-mails";
import { announceSales, remindSales } from "../../src/lib/sale-announce";
import { rememberSofia } from "../../src/lib/sofia-last";

const news = async () => {
  // задачите не зависят една от друга: ако едната се провали, другата пак минава
  const [sent, cars, year, sale] = await Promise.allSettled([sendNews(), sofia(), yearPhotos(), sales()]);
  if (sale.status === "rejected") console.error("sales:", sale.reason);
  if (cars.status === "rejected") console.error("sofia:", cars.reason);
  if (year.status === "rejected") console.error("year:", year.reason);
  if (sent.status === "rejected") throw sent.reason;
  return sent.value;
};

/** 🏷 Намаление, насрочено за днес, и ⏳ напомняне в последния ден: само между 9:00 и 21:00 */
const sales = async () => {
  const hour = Number(new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Sofia", hour: "2-digit" }).slice(0, 2));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (hour < 9 || hour >= 21 || !url || !key) return;
  const db = createClient(url, key, { auth: { persistSession: false } });
  // 🔒 докато сайтът е затворен, не викаме хората в магазина; като отворим, тръгва само
  const now = new Date().toISOString();
  const { data: shut } = await db.from("site_notices").select("id").eq("kind", "closed").lte("starts_at", now).gt("ends_at", now).limit(1);
  if (shut?.length) return;
  const [a, b] = await Promise.allSettled([announceSales(db), remindSales(db)]);
  if (b.status === "rejected") console.error("sale reminder:", b.reason);
  if (a.status === "rejected") throw a.reason;
};

const sofia = async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (url && key) await rememberSofia(createClient(url, key, { auth: { persistSession: false } }));
};

/** 🎆 Първа снимка на новата година и последна на старата – само 1–10 януари */
const yearPhotos = async () => {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" }).format(new Date()).slice(5);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (day > "01-10" || !url || !key) return;
  const { error } = await createClient(url, key, { auth: { persistSession: false } }).rpc("decide_year_photos");
  if (error) throw new Error(error.message);
};

const sendNews = async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return new Response("missing env", { status: 500 });
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data: due, error } = await db.rpc("send_due_news");
  if (error) {
    console.error("send_due_news:", error.message);
    return new Response("db", { status: 500 });
  }
  for (const n of (due ?? []) as { text: string; email?: boolean }[]) if (n.email) await mailNews(db, n.text).catch((e) => console.error("news mail:", e));
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!due?.length || !priv) return new Response("ok");
  webpush.setVapidDetails("mailto:busspotburgas@gmail.com", VAPID_PUBLIC_KEY, priv);
  for (let from = 0; ; from += 1000) {
    const { data: subs } = await db.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").order("id").range(from, from + 999);
    const { data: unread } = await db.rpc("unread_counts", { p_ids: [...new Set((subs ?? []).map((s) => s.user_id))] });
    const badge = new Map(((unread ?? []) as { user_id: string; n: number }[]).map((x) => [x.user_id, x.n]));
    for (const n of due as { text: string }[]) {
      await Promise.all(
        (subs ?? []).map(async (s) => {
          const payload = JSON.stringify({ title: "busspotburgas", body: `📢 ${n.text}`, url: "/bg/notifications", badge: badge.get(s.user_id) });
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
          }
        })
      );
    }
    if ((subs ?? []).length < 1000) break;
  }
  return new Response("ok");
};

export default news;

export const config: Config = { schedule: "*/15 * * * *" };
