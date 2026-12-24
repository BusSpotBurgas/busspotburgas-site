import "server-only";

import { allRows } from "./all-rows";
import { createSessionClient } from "./supabase/server";

export type CollectionItem = { fleet: string; model: string; photo: string; count: number; first: string };

/** Всички коли, които спотърът е снимал (одобрени снимки): последна снимка, брой снимки и кога е първата. */
export async function getMyCollection(uid: string): Promise<CollectionItem[]> {
  const db = await createSessionClient();
  const data = await allRows<{ id: string; created_at: string; vehicles: { fleet_number: string; model_id: string } | null }>((a, b) =>
    db
      .from("photos")
      .select("id,created_at,vehicles(fleet_number,model_id)")
      .eq("user_id", uid)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .order("id")
      .range(a, b)
  );
  const map = new Map<string, CollectionItem>();
  for (const p of data) {
    if (!p.vehicles) continue;
    const cur = map.get(p.vehicles.fleet_number);
    if (cur) {
      cur.count++;
      cur.first = p.created_at;
    } else map.set(p.vehicles.fleet_number, { fleet: p.vehicles.fleet_number, model: p.vehicles.model_id, photo: p.id, count: 1, first: p.created_at });
  }
  return [...map.values()].sort((a, b) => a.fleet.length - b.fleet.length || a.fleet.localeCompare(b.fleet));
}
