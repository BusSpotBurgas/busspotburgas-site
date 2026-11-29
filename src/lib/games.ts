import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { hasSupabase } from "./supabase/env";
import { createPublicClient } from "./supabase/server";

export type GamePhoto = { id: string; user: string | null; fleet: string; model: string };
export type DuelRow = { photo_id: string; wins: number; games: number; fleet: string };

/** Одобрени снимки отвън – за „Кой модел е това?“, „Отгатни номера“ и дуела. */
export async function getGamePhotos(): Promise<GamePhoto[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos");
  if (!hasSupabase) return [];
  const { data } = await createPublicClient()
    .from("photos")
    .select("id,user_id,vehicles(fleet_number,model_id)")
    .eq("status", "approved")
    .eq("kind", "exterior")
    .order("created_at", { ascending: false })
    .limit(600);
  return ((data ?? []) as unknown as { id: string; user_id: string | null; vehicles: { fleet_number: string; model_id: string } | null }[])
    .filter((p) => p.vehicles)
    .map((p) => ({ id: p.id, user: p.user_id, fleet: p.vehicles!.fleet_number, model: p.vehicles!.model_id }));
}

/** Понеделник 00:00 по София (началото на седмичния турнир). */
export function weekStart(): Date {
  const now = new Date();
  const sofia = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Sofia" }));
  const diff = (sofia.getDay() + 6) % 7;
  const start = new Date(now.getTime() - diff * 86400000 - (sofia.getHours() * 3600 + sofia.getMinutes() * 60 + sofia.getSeconds()) * 1000);
  start.setMilliseconds(0);
  return start;
}

/** Класирането от дуелите. */
export async function getDuelTop(since: string): Promise<DuelRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("duel");
  if (!hasSupabase) return [];
  const db = createPublicClient();
  const { data } = await db.rpc("duel_top", { p_since: since, p_limit: 10 });
  const rows = (data ?? []) as { photo_id: string; wins: number; games: number }[];
  if (!rows.length) return [];
  const { data: ph } = await db.from("photos").select("id,vehicles(fleet_number)").in("id", rows.map((r) => r.photo_id));
  const fleet = new Map(((ph ?? []) as unknown as { id: string; vehicles: { fleet_number: string } | null }[]).map((p) => [p.id, p.vehicles?.fleet_number ?? ""]));
  return rows.map((r) => ({ ...r, fleet: fleet.get(r.photo_id) ?? "" }));
}
