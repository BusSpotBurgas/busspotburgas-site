import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { allRows } from "./all-rows";
import type { Rank } from "./game";
import { CROWN_ICON, getMonthCrowns } from "./crowns";
import { hasSupabase } from "./supabase/env";
import { createPublicClient } from "./supabase/server";

export type SpotterCard = {
  id: string;
  name: string;
  avatar: string | null;
  tiktok: string | null;
  city: string | null;
  isAdmin: boolean;
  points: number;
  rank: Rank;
  photos: number;
  holders: { fleet: string; model: string; role: "owner" | "partner" }[];
  lastSeen: string | null;
  /** 👑🥈🥉 – топ 3 на миналия месец */
  crown: string | null;
  crownPlace: 1 | 2 | 3 | null;
};

/** Всички спотъри с име: точки, ранг, брой снимки и титуляри (без имейли и лични данни). */
export async function getSpotterDirectory(): Promise<SpotterCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("fleet", "photos", "spotters");
  if (!hasSupabase) return [];
  const db = createPublicClient();
  const [profiles, holders, points, photos, crowns] = await Promise.all([
    db.from("profiles").select("id,display_name,avatar_url,tiktok,role,city,last_seen_at").not("display_name", "is", null).limit(5000),
    db.from("vehicle_holders").select("user_id,role,vehicles(fleet_number,model_id)").limit(10000),
    db.from("user_points").select("user_id,total,rank").limit(5000),
    allRows<{ user_id: string | null }>((a, b) => db.from("photos").select("user_id").eq("status", "approved").order("id").range(a, b)),
    getMonthCrowns(),
  ]);
  const pts = new Map((points.data ?? []).map((p) => [p.user_id as string, p]));
  const photoCount = new Map<string, number>();
  for (const p of photos) if (p.user_id) photoCount.set(p.user_id as string, (photoCount.get(p.user_id as string) ?? 0) + 1);
  const hold = new Map<string, SpotterCard["holders"]>();
  for (const h of (holders.data ?? []) as unknown as { user_id: string; role: "owner" | "partner"; vehicles: { fleet_number: string; model_id: string } | null }[]) {
    if (!h.vehicles) continue;
    const list = hold.get(h.user_id) ?? [];
    list.push({ fleet: h.vehicles.fleet_number, model: h.vehicles.model_id, role: h.role });
    hold.set(h.user_id, list);
  }
  return (profiles.data ?? [])
    .map((p) => {
      const id = p.id as string;
      const pt = pts.get(id);
      return {
        id,
        name: p.display_name as string,
        avatar: (p.avatar_url as string | null) ?? null,
        tiktok: (p.tiktok as string | null) ?? null,
        city: (p.city as string | null) ?? null,
        lastSeen: (p.last_seen_at as string | null) ?? null,
        crown: crowns.top[id] ? CROWN_ICON[crowns.top[id].place] : null,
        crownPlace: crowns.top[id]?.place ?? null,
        isAdmin: p.role === "admin",
        points: Number(pt?.total ?? 0),
        rank: ((pt?.rank as Rank) ?? "rookie") as Rank,
        photos: photoCount.get(id) ?? 0,
        holders: (hold.get(id) ?? []).sort((a, b) => (a.role === b.role ? a.fleet.localeCompare(b.fleet) : a.role === "owner" ? -1 : 1)),
      };
    })
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "bg"));
}
