// Всеки ден в 18:00 българско време (16:00 UTC; през лятото – 19:00):
//  8) напомняне до админите за снимки, които чакат над 24 часа;
//  9) мисия на деня за утре (еднодневно предизвикателство за линия);
//  1) обобщение до админите – какво чака одобрение;
//  2) изтриване на отказани и непоправени снимки, по-стари от 30 дни;
//  3) предупреждение, ако мястото за снимки свършва.
// Работи със секретния ключ на Supabase и Gmail паролата (само в Netlify).
import type { Config } from "@netlify/functions";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

const SITE = process.env.URL ?? "https://busspotburgas.netlify.app";
const GB = 1024 ** 3;

const daily = async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return new Response("missing env", { status: 500 });
  const db = createClient(url, key, { auth: { persistSession: false } });

  // 2) Почистване
  const cutoff = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const { data: old } = await db.from("photos").select("id,user_id").eq("status", "rejected").lt("reviewed_at", cutoff).limit(200);
  for (const p of old ?? []) {
    if (p.user_id) await db.storage.from("photos-private").remove(["original", "display", "thumb"].map((f) => `${p.user_id}/${p.id}/${f}`));
    await db.storage.from("photos-public").remove([`${p.id}/display`, `${p.id}/thumb`]);
    await db.from("photos").delete().eq("id", p.id);
  }

  // 4) Покани за ортак: напомняне след 3 дни, отказ след 7 дни без отговор
  const day = 24 * 3600 * 1000;
  const { data: invites } = await db
    .from("holder_invites")
    .select("id,created_at,reminded_at,owner_id,requester_id,vehicles(fleet_number),profiles:requester_id(display_name)")
    .eq("status", "pending");
  const notes: { user_id: string; type: string; data: Record<string, unknown> }[] = [];
  const mails: { to: string; subject: string; text: string }[] = [];
  for (const i of invites ?? []) {
    const age = Date.now() - new Date(i.created_at).getTime();
    const fleet = (i.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
    const from = (i.profiles as unknown as { display_name: string | null } | null)?.display_name ?? "";
    if (age > 7 * day) {
      await db.from("holder_invites").update({ status: "expired", answered_at: new Date().toISOString() }).eq("id", i.id);
      notes.push({ user_id: i.requester_id, type: "invite_expired", data: { fleet } });
    } else if (age > 3 * day && !i.reminded_at && i.owner_id) {
      await db.from("holder_invites").update({ reminded_at: new Date().toISOString() }).eq("id", i.id);
      notes.push({ user_id: i.owner_id, type: "invite_reminder", data: { fleet, from } });
      const { data: u } = await db.auth.admin.getUserById(i.owner_id);
      if (u.user?.email) mails.push({ to: u.user.email, subject: `Напомняне: ${from} чака отговор за ${fleet} · busspotburgas`, text: `${from} иска да стане ортак на ${fleet}. Без отговор до 4 дни поканата се отказва.
${SITE}/bg/me#holders-activity` });
    }
  }

  // 5) Гласувания за собственик с изтекъл срок → отчитане (равенство → админът решава)
  const { data: due } = await db.from("owner_elections").select("id").eq("status", "open").lt("ends_at", new Date().toISOString());
  for (const e of due ?? []) await db.rpc("resolve_election", { p_election: e.id });

  // 7) На 1-во число (българско време) – снимка и спотър на изминалия месец
  const sofia = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Sofia" }));
  if (sofia.getDate() === 1) {
    const prev = new Date(sofia.getFullYear(), sofia.getMonth() - 1, 1);
    const month = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}-01`;
    const { error } = await db.rpc("decide_month", { p_month: month });
    if (error) console.error("decide_month:", error.message);
  }

  // 9) Мисия на деня за УТРЕ: „Снимай кола на линия X“ – еднодневно предизвикателство (само линии с цифри,
  //    за да няма бъркане между латиница и кирилица; различна от вчерашната)
  {
    const tomorrow = new Date(Date.now() + day).toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" });
    const { data: exists } = await db.from("challenges").select("id").like("title", "Мисия на деня%").eq("starts_on", tomorrow).limit(1);
    if (!exists?.length) {
      const { data: lines } = await db.from("transit_lines").select("id").order("sort_order");
      const nums = ((lines ?? []) as { id: string }[]).map((l) => l.id).filter((id) => /^\d+$/.test(id));
      const { data: last } = await db.from("challenges").select("param").like("title", "Мисия на деня%").order("starts_on", { ascending: false }).limit(1);
      const prev = (last?.[0]?.param as string | undefined) ?? "";
      const pool = nums.filter((n) => n !== prev);
      if (pool.length) {
        let h = 0;
        for (const ch of tomorrow) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        const line = pool[h % pool.length];
        await db.from("challenges").insert({
          title: `Мисия на деня: линия ${line}`,
          description: `Снимай кола на линия ${line} днес и вземи бонус точки.`,
          kind: "line", param: line, target: 1, points: 15, starts_on: tomorrow, ends_on: tomorrow,
        });
      }
    }
  }
  // 6) Стари известия (над 90 дни)
  await db.from("notifications").delete().lt("created_at", new Date(Date.now() - 90 * day).toISOString());
  if (notes.length) await db.from("notifications").insert(notes);

  // 1) + 3) Обобщение за админите
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [{ count: pending }, { count: claims }, { count: newUsers }, usage, { count: comments }, { count: reports }, { count: videos }] = await Promise.all([
    db.from("photos").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("photo_claims").select("id", { count: "exact", head: true }).eq("resolved", false),
    db.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", since),
    db.rpc("storage_usage"),
    db.from("photo_comments").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("reports").select("id", { count: "exact", head: true }).eq("resolved", false),
    db.from("videos").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const used = ((usage.data ?? []) as { bytes: number }[]).reduce((s, u) => s + Number(u.bytes), 0);

  // 8) Напомняне: снимки, които чакат одобрение повече от 24 часа → известие до всеки админ
  const { count: waiting } = await db.from("photos").select("id", { count: "exact", head: true }).eq("status", "pending").lt("created_at", since);
  if ((waiting ?? 0) > 0) {
    const { data: adminIds } = await db.from("profiles").select("id").eq("role", "admin");
    if (adminIds?.length) await db.from("notifications").insert(adminIds.map((a) => ({ user_id: a.id, type: "queue_waiting", data: { count: waiting } })));
  }
  const pct = Math.round((used / GB) * 100);
  const lowSpace = pct >= 85;

  const pass = process.env.GMAIL_APP_PASSWORD;
  const transport = pass
    ? nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: process.env.GMAIL_USER ?? "busspotburgas@gmail.com", pass } })
    : null;
  for (const m of mails) {
    await transport?.sendMail({ from: `"busspotburgas" <${process.env.GMAIL_USER ?? "busspotburgas@gmail.com"}>`, ...m }).catch(() => {});
  }
  if (pass && ((pending ?? 0) > 0 || (claims ?? 0) > 0 || (comments ?? 0) > 0 || (reports ?? 0) > 0 || (videos ?? 0) > 0 || lowSpace)) {
    const { data: admins } = await db.from("profiles").select("id").eq("role", "admin");
    const emails: string[] = [];
    for (const a of admins ?? []) {
      const { data } = await db.auth.admin.getUserById(a.id);
      if (data.user?.email) emails.push(data.user.email);
    }
    if (emails.length) {
      const lines = [
        `Снимки за одобрение: ${pending ?? 0}${waiting ? ` (от тях ${waiting} чакат над 24 ч!)` : ""}`,
        `Спорове за авторство: ${claims ?? 0}`,
        `Коментари за одобрение: ${comments ?? 0}`,
        `Докладвания: ${reports ?? 0}`,
        `Видео връзки за одобрение: ${videos ?? 0}`,
        `Нови спотъри за 24 ч: ${newUsers ?? 0}`,
        `Място за снимки: ${(used / 1024 ** 2).toFixed(0)} MB от 1 GB (${pct}%)${lowSpace ? " – СВЪРШВА!" : ""}`,
        `Изтрити стари отказани снимки: ${old?.length ?? 0}`,
      ];
      await transport!.sendMail({
        from: `"busspotburgas" <${process.env.GMAIL_USER ?? "busspotburgas@gmail.com"}>`,
        to: emails.join(","),
        subject: `Обобщение за деня · ${pending ?? 0} за одобрение · busspotburgas`,
        text: `${lines.join("\n")}\n\n${SITE}/bg/admin/queue`,
        html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#0F1B26"><h2 style="margin:0 0 12px">Обобщение за деня</h2>${lines
          .map((l) => `<div>${l.replace(/[<>&]/g, "")}</div>`)
          .join("")}<p style="margin-top:18px"><a href="${SITE}/bg/admin/queue" style="background:#0B6FA4;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;font-weight:700">Към опашката</a></p></div>`,
      });
    }
  }
  return new Response("ok");
};

export default daily;

export const config: Config = { schedule: "0 16 * * *" };
