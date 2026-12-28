import "server-only";

import { cacheLife } from "next/cache";
import { hasSupabase } from "./supabase/env";
import { createPublicClient } from "./supabase/server";

/** Коя година се посреща: от 31 декември до 3 януари, иначе null. day = „2026-12-31“ по София. */
export function newYearOf(day: string): number | null {
  const y = Number(day.slice(0, 4));
  const md = day.slice(5);
  return md === "12-31" ? y + 1 : md <= "01-03" ? y : null;
}

/** Полунощ в България (през зимата е винаги +02:00) */
export const newYearMidnight = (year: number) => Date.parse(`${year}-01-01T00:00:00+02:00`);

/** Кой получи значката „Първа снимка“ (дава я базата, миграция 0059) */
export async function getFirstPhotoWinner(year: number): Promise<{ id: string; name: string } | null> {
  "use cache";
  cacheLife("minutes");
  if (!hasSupabase) return null;
  const db = createPublicClient();
  const { data } = await db.from("user_badges").select("user_id").eq("badge", "first_photo").eq("ref", String(year)).limit(1);
  const id = data?.[0]?.user_id as string | undefined;
  if (!id) return null;
  const { data: p } = await db.from("profiles").select("display_name").eq("id", id).maybeSingle();
  return p?.display_name ? { id, name: p.display_name as string } : null;
}
