import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { allRows } from "./all-rows";
import { hasSupabase } from "./supabase/env";
import { createPublicClient } from "./supabase/server";
import { sofiaMidnight } from "./week";

export type Crowns = { month: string; monthEn: string; top: Record<string, { place: 1 | 2 | 3; photos: number }> };

const MONTHS_BG = ["януари", "февруари", "март", "април", "май", "юни", "юли", "август", "септември", "октомври", "ноември", "декември"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Топ 3 спотъри на МИНАЛИЯ месец (най-много одобрени снимки, качени през месеца) – за короните. */
export async function getMonthCrowns(): Promise<Crowns> {
  "use cache";
  cacheLife("hours");
  cacheTag("photos", "spotters");
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Sofia" }));
  const y = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const m = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
  const out: Crowns = { month: MONTHS_BG[m], monthEn: MONTHS_EN[m], top: {} };
  if (!hasSupabase) return out;
  const from = sofiaMidnight(`${y}-${String(m + 1).padStart(2, "0")}-01`);
  const to = sofiaMidnight(m === 11 ? `${y + 1}-01-01` : `${y}-${String(m + 2).padStart(2, "0")}-01`);
  const db = createPublicClient();
  const data = await allRows<{ user_id: string | null }>((a, b) => db.from("photos").select("user_id").eq("status", "approved").gte("created_at", from).lt("created_at", to).order("id").range(a, b));
  const n = new Map<string, number>();
  for (const p of data) if (p.user_id) n.set(p.user_id as string, (n.get(p.user_id as string) ?? 0) + 1);
  [...n.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .forEach(([id, photos], i) => (out.top[id] = { place: (i + 1) as 1 | 2 | 3, photos }));
  return out;
}

export const CROWN_ICON = { 1: "👑", 2: "🥈", 3: "🥉" } as const;
/** Бонус точки на 1-во число за топ 3 на миналия месец (дава ги нощната задача daily.mts – там е същото) */
export const CROWN_POINTS = { 1: 100, 2: 60, 3: 30 } as const;
