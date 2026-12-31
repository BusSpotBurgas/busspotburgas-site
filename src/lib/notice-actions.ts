"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "./auth";
import { hasWords } from "./notice-title";
import { createSessionClient } from "./supabase/server";

type R = { ok: true } | { error: string };
const clean = (s: unknown, max: number) => String(s ?? "").trim().slice(0, max);

async function admin() {
  const u = await getCurrentUser();
  return u && u.profile.role === "admin" && u.aal === "aal2" ? u : null;
}

export async function createNoticeAction(input: {
  kind: "maintenance" | "info" | "popup" | "closed";
  title: string;
  body: string;
  linkUrl: string;
  linkLabel: string;
  startInMin: number;
  durationMin: number;
  blockUploads: boolean;
}): Promise<R> {
  if (!(await admin())) return { error: "not_admin" };
  const title = clean(input.title, 120);
  // само емоджи не стига: базата брои знаците по друг начин от браузъра и отказва реда
  if (!hasWords(title)) return { error: "title" };
  if (!["maintenance", "info", "popup", "closed"].includes(input.kind)) return { error: "bad" };
  const link = clean(input.linkUrl, 300);
  if (link && !/^(\/|https?:\/\/)/.test(link)) return { error: "link" };
  const startIn = Math.max(0, Math.min(7 * 24 * 60, Math.round(Number(input.startInMin) || 0)));
  const dur = Math.max(1, Math.min(60 * 24 * 60, Math.round(Number(input.durationMin) || 15)));
  const starts = new Date(Date.now() + startIn * 60000);
  const ends = new Date(starts.getTime() + dur * 60000);
  const db = await createSessionClient();
  const { error } = await db.from("site_notices").insert({
    kind: input.kind,
    title,
    body: clean(input.body, 500) || null,
    link_url: link || null,
    link_label: clean(input.linkLabel, 40) || null,
    starts_at: starts.toISOString(),
    ends_at: ends.toISOString(),
    block_uploads: input.kind === "closed" || Boolean(input.blockUploads),
  });
  if (error) return { error: "generic" };
  revalidatePath("/[lang]/admin/notices", "page");
  return { ok: true };
}

/** Спира съобщението веднага (краят става „сега“). */
export async function stopNoticeAction(id: number): Promise<R> {
  if (!(await admin())) return { error: "not_admin" };
  const db = await createSessionClient();
  const now = new Date();
  const { data } = await db.from("site_notices").select("starts_at,kind").eq("id", id).maybeSingle();
  if (!data) return { error: "generic" };
  // краят трябва да е след началото – за още непочнало съобщение го местим назад
  const starts = new Date(data.starts_at as string);
  if (data.kind === "closed" && starts > now) return deleteNoticeAction(id); // още не е затворено – няма какво да се пази
  const patch = starts < now ? { ends_at: now.toISOString() } : { starts_at: new Date(now.getTime() - 2000).toISOString(), ends_at: now.toISOString() };
  const { error } = await db.from("site_notices").update(patch).eq("id", id);
  if (error) return { error: "generic" };
  revalidatePath("/[lang]/admin/notices", "page");
  return { ok: true };
}

export async function deleteNoticeAction(id: number): Promise<R> {
  if (!(await admin())) return { error: "not_admin" };
  const db = await createSessionClient();
  // по затворените дни базата знае да не прекъсва поредните дни → минало затваряне не се трие
  const { error } = await db.from("site_notices").delete().eq("id", id).or(`kind.neq.closed,starts_at.gt.${new Date().toISOString()}`);
  if (error) return { error: "generic" };
  revalidatePath("/[lang]/admin/notices", "page");
  return { ok: true };
}
