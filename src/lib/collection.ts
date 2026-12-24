import "server-only";

import { allRows } from "./all-rows";
import { previews } from "./photo-store";
import { createSessionClient } from "./supabase/server";

export type CollectionItem = { fleet: string; model: string; photo: string; count: number; first: string };
export type PendingItem = { fleet: string; model: string; preview: string | null; count: number };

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

/** Колите, за които спотърът е пратил снимка и тя още чака одобрение (вижда ги само той). */
export async function getMyPending(uid: string): Promise<PendingItem[]> {
  const db = await createSessionClient();
  const data = await allRows<{ id: string; vehicles: { fleet_number: string; model_id: string } | null }>((a, b) =>
    db
      .from("photos")
      .select("id,vehicles(fleet_number,model_id)")
      .eq("user_id", uid)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .order("id")
      .range(a, b)
  );
  const map = new Map<string, { id: string; model: string; count: number }>();
  for (const p of data) {
    if (!p.vehicles) continue;
    const cur = map.get(p.vehicles.fleet_number);
    if (cur) cur.count++;
    else map.set(p.vehicles.fleet_number, { id: p.id, model: p.vehicles.model_id, count: 1 });
  }
  // Без картинка е по-добре, отколкото колекцията да не се отвори
  const urls = await previews([...map.values()].map((v) => ({ uid, id: v.id })), 3600, "thumb").catch(() => new Map<string, string>());
  return [...map].map(([fleet, v]) => ({ fleet, model: v.model, count: v.count, preview: urls.get(v.id) ?? null }));
}
