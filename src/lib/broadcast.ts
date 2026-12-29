// Пращане до много хора: телефон (push) и имейл. Ползва се от сайта и от netlify/functions,
// затова е без „server-only“ и получава готова връзка със секретния ключ.
import type { SupabaseClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import * as webpush from "web-push";
import { SITE } from "./mail-layout";
import { VAPID_PUBLIC_KEY } from "./push-public";

export type L = "bg" | "en";
export type Mail = { subject: string; html: string; text: string };
export type Person = { id: string; name: string; l: L; prefs: Record<string, boolean> };

/** Всички одобрени спотъри и админите. */
export async function approvedPeople(db: SupabaseClient): Promise<Person[]> {
  const { data, error } = await db.from("profiles").select("id,display_name,locale,email_prefs,approved,role").not("display_name", "is", null).limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .filter((p) => p.approved || p.role === "admin")
    .map((p) => ({ id: p.id as string, name: p.display_name as string, l: p.locale === "en" ? "en" : "bg", prefs: (p.email_prefs as Record<string, boolean> | null) ?? {} }));
}

/** Push до телефоните; за всеки човек – негов текст и връзка. */
export async function pushEach(db: SupabaseClient, to: Map<string, { body: string; url: string }>) {
  const secret = process.env.VAPID_PRIVATE_KEY;
  if (!secret || !to.size) return;
  webpush.setVapidDetails("mailto:busspotburgas@gmail.com", VAPID_PUBLIC_KEY, secret);
  const [{ data: subs }, { data: unread }] = await Promise.all([
    db.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth").limit(5000),
    db.rpc("unread_counts", { p_ids: [...to.keys()] }),
  ]);
  const badge = new Map(((unread ?? []) as { user_id: string; n: number }[]).map((x) => [x.user_id, x.n]));
  await Promise.all(
    (subs ?? []).map(async (s) => {
      const m = to.get(s.user_id as string);
      if (!m) return;
      const payload = JSON.stringify({ title: "busspotburgas", ...m, badge: badge.get(s.user_id as string) });
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
      }
    })
  );
}

/** Имейл до всеки от списъка с потвърден адрес. Всяко писмо е отделно и никой не вижда чужд адрес. */
export async function mailEach(db: SupabaseClient, to: Map<string, Mail>) {
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!pass || !to.size) return;
  const user = process.env.GMAIL_USER ?? "busspotburgas@gmail.com";
  const out: (Mail & { to: string })[] = [];
  for (let page = 1; page <= 10; page++) {
    const { data: list, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    for (const u of list.users) {
      const m = to.get(u.id);
      if (m && u.email && u.email_confirmed_at) out.push({ ...m, to: u.email });
    }
    if (list.users.length < 1000) break;
  }
  // няколко едновременно, за да стигне времето на Netlify
  const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, pool: true, maxConnections: 4, auth: { user, pass } });
  const done = await Promise.allSettled(out.map((m) => transport.sendMail({ from: `"busspotburgas" <${user}>`, headers: { "List-Unsubscribe": `<${SITE}/bg/settings>` }, ...m })));
  transport.close();
  const failed = done.filter((d) => d.status === "rejected").length;
  if (failed) console.error(`mail: ${failed} от ${out.length} не тръгнаха`);
}
