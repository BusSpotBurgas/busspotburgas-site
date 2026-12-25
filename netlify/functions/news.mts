// На всеки 15 минути: насрочените новини, чийто час е дошъл.
// Базата (send_due_news) записва известията в камбанката точно веднъж; тук се пращат и на телефоните (push).
import type { Config } from "@netlify/functions";
import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";
import { VAPID_PUBLIC_KEY } from "../../src/lib/push-public";

const news = async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return new Response("missing env", { status: 500 });
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data: due, error } = await db.rpc("send_due_news");
  if (error) {
    console.error("send_due_news:", error.message);
    return new Response("db", { status: 500 });
  }
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!due?.length || !priv) return new Response("ok");
  webpush.setVapidDetails("mailto:busspotburgas@gmail.com", VAPID_PUBLIC_KEY, priv);
  for (let from = 0; ; from += 1000) {
    const { data: subs } = await db.from("push_subscriptions").select("id,endpoint,p256dh,auth").order("id").range(from, from + 999);
    for (const n of due as { text: string }[]) {
      const payload = JSON.stringify({ title: "busspotburgas", body: `📢 ${n.text}`, url: "/bg/notifications" });
      await Promise.all(
        (subs ?? []).map(async (s) => {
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
