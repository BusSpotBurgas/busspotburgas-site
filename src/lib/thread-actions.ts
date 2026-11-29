"use server";

import { after } from "next/server";
import { getCurrentUser } from "./auth";
import { layout, sendMail, SITE } from "./mail";
import { notifyUsers } from "./notify";
import { createAdminClient, createSessionClient } from "./supabase/server";

type R = { ok: true } | { error: "login" | "empty" | "no_thread" | "rate_limit" | "not_admin" | "generic" };
const UUID_RE = /^[0-9a-f-]{36}$/i;
const clean = (s: unknown) => String(s ?? "").replace(/\r\n/g, "\n").trim().slice(0, 1000);

/**
 * Съобщение в разговор с админа.
 *  • toUser зададен → админът пише на този спотър (той получава известие + push);
 *  • без toUser → спотърът отговаря в своя разговор (админите получават известие + push).
 */
export async function sendThreadMessageAction(text: string, toUser?: string): Promise<R> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const body = clean(text);
  if (!body) return { error: "empty" };
  const db = await createSessionClient();

  if (toUser) {
    if (user.profile.role !== "admin" || user.aal !== "aal2") return { error: "not_admin" };
    if (!UUID_RE.test(toUser) || toUser === user.id) return { error: "generic" };
    const { error } = await db.from("admin_messages").insert({ user_id: toUser, from_admin: true, body });
    if (error) return { error: "generic" };
    after(async () => {
      await notifyUsers([toUser], "message", { text: body.slice(0, 140) });
      await emailFromAdmin(toUser, body);
    });
    return { ok: true };
  }

  const { error } = await db.from("admin_messages").insert({ user_id: user.id, from_admin: false, body });
  if (error) return { error: error.message.includes("no_thread") ? "no_thread" : error.message.includes("rate_limit") ? "rate_limit" : "generic" };
  after(async () => {
    const { data: admins } = await createAdminClient().from("profiles").select("id").eq("role", "admin");
    await notifyUsers((admins ?? []).map((a) => a.id as string), "message_reply", {
      author: user.profile.display_name ?? "spotter",
      text: body.slice(0, 140),
      ref: user.id,
    });
  });
  return { ok: true };
}

/** Имейл до спотъра с цялото съобщение от админа и бутон към разговора (идва винаги). */
async function emailFromAdmin(uid: string, body: string) {
  try {
    const admin = createAdminClient();
    const [{ data: u }, { data: p }] = await Promise.all([
      admin.auth.admin.getUserById(uid),
      admin.from("profiles").select("locale").eq("id", uid).maybeSingle(),
    ]);
    const to = u.user?.email;
    if (!to) return;
    const en = p?.locale === "en";
    const lang = en ? "en" : "bg";
    const title = en ? "The admin wrote to you" : "Админът ти писа";
    const href = `${SITE}/${lang}/messages`;
    const lines = body.split(/\n+/).filter(Boolean);
    const html = layout({
      title,
      lines,
      button: { label: en ? "Reply" : "Отговори", href },
      footer: en ? "Reply on the site – answers to this email are not read." : "Отговори в сайта – отговорите на този имейл не се четат.",
    });
    await sendMail(to, `${title} · busspotburgas`, html, `${title}\n\n${body}\n\n${href}`);
  } catch (e) {
    console.error("admin message mail:", e);
  }
}

/** Отбелязва разговора като прочетен (спотърът – своя; админът – на даден спотър). */
export async function markThreadReadAction(userId?: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  if (userId && !UUID_RE.test(userId)) return;
  const db = await createSessionClient();
  await db.rpc("mark_thread_read", { p_user: userId ?? null });
}
