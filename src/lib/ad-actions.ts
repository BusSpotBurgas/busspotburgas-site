"use server";

import { updateTag } from "next/cache";
import { getCurrentUser } from "./auth";
import { createSessionClient } from "./supabase/server";

/** Обединява няколко изписвания на реклама в едно (сменя ги във всички снимки). */
export async function mergeAdsAction(from: string[], to: string): Promise<{ ok: true; changed: number } | { error: string }> {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return { error: "not_admin" };
  const target = String(to ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const list = [...new Set((from ?? []).map((x) => String(x)).filter((x) => x && x !== target))].slice(0, 50);
  if (!target || !list.length) return { error: "empty" };
  const db = await createSessionClient();
  const { data, error } = await db.from("photos").update({ ad: target, no_ad: false }).in("ad", list).select("id");
  if (error) return { error: "generic" };
  updateTag("photos");
  return { ok: true, changed: data?.length ?? 0 };
}
