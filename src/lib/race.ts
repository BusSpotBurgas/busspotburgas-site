import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { allRows } from "./all-rows";
import { getLeaderboard } from "./game";
import { hasSupabase } from "./supabase/env";
import { createPublicClient } from "./supabase/server";
import { sofiaMidnight, weekStart } from "./week";

export type RaceRow = { uid: string; name: string; /** място в края на всяка седмица; null = извън показаните */ places: (number | null)[]; totals: number[] };
export type Race = { /** ГГГГ-ММ-ДД – последният ден на седмицата; последното е „сега“ */ days: string[]; rows: RaceRow[] };

const WEEKS = 7;
const SHOWN = 6;

/** „Кой кого изпреварва“: местата по общ брой одобрени снимки в края на последните седмици. */
export async function getRace(): Promise<Race> {
  "use cache";
  cacheLife("hours");
  cacheTag("photos", "leaderboard");
  if (!hasSupabase) return { days: [], rows: [] };
  const db = createPublicClient();
  const [photos, people] = await Promise.all([
    allRows<{ user_id: string | null; created_at: string }>((a, b) => db.from("photos").select("user_id,created_at").eq("status", "approved").order("id").range(a, b)),
    getLeaderboard("all", undefined, 200),
  ]);
  const names = new Map(people.map((p) => [p.user_id, p.display_name]));

  // Границите: полунощ срещу понеделник за всяка минала седмица + „сега“
  const monday = new Date(`${weekStart()}T12:00:00Z`);
  const ends = Array.from({ length: WEEKS }, (_, i) => {
    const d = new Date(monday);
    d.setUTCDate(d.getUTCDate() - 7 * (WEEKS - 1 - i));
    const last = new Date(d);
    last.setUTCDate(last.getUTCDate() - 1);
    return { before: Date.parse(sofiaMidnight(d.toISOString().slice(0, 10))), day: last.toISOString().slice(0, 10) };
  });
  ends.push({ before: Infinity, day: "" });

  const steps = ends
    .map(({ before, day }) => {
      const totals = new Map<string, number>();
      for (const p of photos) if (p.user_id && names.has(p.user_id) && Date.parse(p.created_at) < before) totals.set(p.user_id, (totals.get(p.user_id) ?? 0) + 1);
      const order = [...totals].sort((a, b) => b[1] - a[1] || names.get(a[0])!.localeCompare(names.get(b[0])!)).map(([id]) => id);
      return { day, totals, order };
    })
    .filter((s) => s.order.length >= 3); // първите дни на сайта – още няма кого да изпревариш
  const now = steps.at(-1);
  if (!now) return { days: [], rows: [] };
  return {
    days: steps.map((s) => s.day),
    rows: now.order.slice(0, SHOWN).map((uid) => ({
      uid,
      name: names.get(uid)!,
      places: steps.map((s) => {
        const i = s.order.indexOf(uid);
        return i >= 0 && i < SHOWN ? i + 1 : null;
      }),
      totals: steps.map((s) => s.totals.get(uid) ?? 0),
    })),
  };
}
