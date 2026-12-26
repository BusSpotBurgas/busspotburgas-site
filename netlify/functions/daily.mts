// Всеки ден в 18:00 българско време (16:00 UTC; през лятото – 19:00):
//  8) напомняне до админите за снимки, които чакат над 24 часа;
//  9) мисия на деня за утре (еднодневно предизвикателство за линия);
//  1) обобщение до админите – какво чака одобрение;
//  2) изтриване на отказани и непоправени снимки, по-стари от 30 дни;
//  3) предупреждение, ако мястото за снимки свършва.
// Работи със секретния ключ на Supabase и Gmail паролата (само в Netlify).
import type { Config } from "@netlify/functions";
import { createClient } from "@supabase/supabase-js";
import { AwsClient } from "aws4fetch";
import nodemailer from "nodemailer";

const SITE = process.env.URL ?? "https://busspotburgas.netlify.app";
const GB = 1024 ** 3;

// Файловете на снимките са в Cloudflare R2 (същите настройки като в src/lib/r2.ts); без тях – в Supabase Storage
const R2 = { account: process.env.R2_ACCOUNT_ID, key: process.env.R2_ACCESS_KEY_ID, secret: process.env.R2_SECRET_ACCESS_KEY, pub: process.env.R2_PUBLIC_BUCKET ?? "busspot-photos", priv: process.env.R2_PRIVATE_BUCKET ?? "busspot-private" };
const r2 = R2.account && R2.key && R2.secret ? new AwsClient({ accessKeyId: R2.key, secretAccessKey: R2.secret, service: "s3", region: "auto" }) : null;
const r2Url = (bucket: string, path = "") => `https://${R2.account}.r2.cloudflarestorage.com/${bucket}${path ? `/${path}` : ""}`;

/** Трие файл от R2 (липсващ файл не е грешка). */
async function r2Delete(bucket: string, path: string) {
  const res = await r2!.fetch(r2Url(bucket, path), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`r2_delete_${res.status}`);
}

/** Колко байта има в кофата. */
async function r2Size(bucket: string) {
  let total = 0;
  let token: string | null = null;
  for (let i = 0; i < 100; i++) {
    const u = new URL(r2Url(bucket));
    u.searchParams.set("list-type", "2");
    if (token) u.searchParams.set("continuation-token", token);
    const res = await r2!.fetch(u.toString());
    if (!res.ok) throw new Error(`r2_list_${res.status}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Size>(\d+)<\/Size>/g)) total += Number(m[1]);
    token = /<IsTruncated>true</.test(xml) ? (xml.match(/<NextContinuationToken>([^<]+)</)?.[1] ?? null) : null;
    if (!token) break;
  }
  return total;
}

/** Полунощ в София за даден ден като ISO (лятото е +03:00, зимата +02:00) – същото като в src/lib/week.ts */
function sofiaMidnight(day: string) {
  const summer = new Date(`${day}T00:00:00+03:00`);
  const ok = summer.toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" }) === day;
  return (ok ? summer : new Date(`${day}T00:00:00+02:00`)).toISOString();
}

const daily = async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return new Response("missing env", { status: 500 });
  const db = createClient(url, key, { auth: { persistSession: false } });

  // 2) Почистване
  const cutoff = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const { data: old } = await db.from("photos").select("id,user_id").eq("status", "rejected").lt("reviewed_at", cutoff).limit(200);
  // „Погледнете пак“: докато някой чака отговор, снимката не се трие
  const { data: asked } = await db.from("photo_appeals").select("photo_id").eq("status", "open").limit(1000);
  const appealed = new Set((asked ?? []).map((a) => a.photo_id as string));
  let removed = 0;
  for (const p of (old ?? []).filter((x) => !appealed.has(x.id))) {
    if (r2) {
      try {
        await Promise.all([
          ...(p.user_id ? ["original", "display", "thumb"].map((f) => r2Delete(R2.priv, `${p.user_id}/${p.id}/${f}`)) : []),
          ...["display", "thumb"].map((f) => r2Delete(R2.pub, `${p.id}/${f}`)),
        ]);
      } catch (e) {
        console.error("cleanup:", p.id, e); // файловете останаха → снимката също, опитваме пак утре
        continue;
      }
    }
    if (p.user_id) await db.storage.from("photos-private").remove(["original", "display", "thumb"].map((f) => `${p.user_id}/${p.id}/${f}`));
    await db.storage.from("photos-public").remove([`${p.id}/display`, `${p.id}/thumb`]);
    const { error } = await db.from("photos").delete().eq("id", p.id);
    if (!error) removed++;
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

    // Подаръци за топ 3 спотъри на месеца (най-много одобрени снимки, качени през месеца): точки + известие.
    // Короната и рамката на снимката сайтът показва сам. award() е веднъж на месец (уникален ref).
    const next = new Date(prev.getFullYear(), prev.getMonth() + 1, 1);
    const iso = (d: Date) => sofiaMidnight(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`);
    const n = new Map<string, number>();
    // Базата връща най-много 1000 реда наведнъж → на части
    for (let from = 0; ; from += 1000) {
      const { data: shots, error: e1 } = await db.from("photos").select("user_id").eq("status", "approved").gte("created_at", iso(prev)).lt("created_at", iso(next)).order("id").range(from, from + 999);
      if (e1) {
        console.error("top_month:", e1.message);
        n.clear(); // по-добре без подаръци, отколкото на грешните хора
        break;
      }
      for (const p of shots ?? []) if (p.user_id) n.set(p.user_id, (n.get(p.user_id) ?? 0) + 1);
      if ((shots ?? []).length < 1000) break;
    }
    const GIFT = [100, 60, 30];
    const MONTHS = ["януари", "февруари", "март", "април", "май", "юни", "юли", "август", "септември", "октомври", "ноември", "декември"];
    const ref = month.slice(0, 7);
    const top = [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    for (const [i, [uid]] of top.entries()) {
      const { data: had } = await db.from("points_ledger").select("id").eq("user_id", uid).eq("reason", "top_month").eq("ref", ref).limit(1);
      if (had?.length) continue;
      const { error: e2 } = await db.rpc("award", { p_user: uid, p_reason: "top_month", p_ref: ref, p_amount: GIFT[i] });
      if (e2) console.error("top_month:", e2.message);
      else notes.push({ user_id: uid, type: "top_month", data: { rank: String(i + 1), count: GIFT[i], text: MONTHS[prev.getMonth()] } });
    }
  }

  // 10) В понеделник – „Снимка на седмицата“ за изминалата седмица (+20 т. и известие)
  if (sofia.getDay() === 1) {
    const prevMon = new Date(sofia.getFullYear(), sofia.getMonth(), sofia.getDate() - 7);
    const wk = `${prevMon.getFullYear()}-${String(prevMon.getMonth() + 1).padStart(2, "0")}-${String(prevMon.getDate()).padStart(2, "0")}`;
    const { error } = await db.rpc("decide_week", { p_week: wk });
    if (error) console.error("decide_week:", error.message);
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
  let used = ((usage.data ?? []) as { bytes: number }[]).reduce((s, u) => s + Number(u.bytes), 0);
  let space = GB;
  if (r2) {
    try {
      used = (await r2Size(R2.pub)) + (await r2Size(R2.priv));
      space = 10 * GB; // безплатното място в Cloudflare R2
    } catch (e) {
      console.error("r2 size:", e);
    }
  }

  // 8) Напомняне: снимки, които чакат одобрение повече от 24 часа → известие до всеки админ
  const { count: waiting } = await db.from("photos").select("id", { count: "exact", head: true }).eq("status", "pending").lt("created_at", since);
  if ((waiting ?? 0) > 0) {
    const { data: adminIds } = await db.from("profiles").select("id").eq("role", "admin");
    if (adminIds?.length) await db.from("notifications").insert(adminIds.map((a) => ({ user_id: a.id, type: "queue_waiting", data: { count: waiting } })));
  }
  const pct = Math.round((used / space) * 100);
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
        `Място за снимки: ${(used / 1024 ** 2).toFixed(0)} MB от ${space / GB} GB (${pct}%)${lowSpace ? " – СВЪРШВА!" : ""}`,
        `Изтрити стари отказани снимки: ${removed}`,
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
