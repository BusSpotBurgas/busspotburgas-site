import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { hasSupabase } from "./supabase/env";
import { createPublicClient } from "./supabase/server";

export type MapMarker = { name: string; lat: number; lon: number; count: number; photos: { id: string; fleet: string }[] };
type Stop = { name: string; lat: number; lon: number };

/** „Спирка „Опера““, „ОПЕРА.“ → „опера“ – за сравняване на мястото със спирките. */
export const normPlace = (s: string) =>
  s
    .toLowerCase()
    .replace(/[„“"'.,()]/g, " ")
    // \b не работи с кирилица – затова границите са интервали
    .replace(/(^|\s)(спирка|сп|до|при|на)(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Спирките на Бургасбус (еднакви имена в двете посоки → средна точка). */
export async function getStops(): Promise<Stop[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("lines");
  if (!hasSupabase) return [];
  const { data } = await createPublicClient().from("transit_stops").select("name,lat,lon").limit(2000);
  const by = new Map<string, { name: string; lat: number; lon: number; n: number }>();
  for (const s of (data ?? []) as Stop[]) {
    const k = normPlace(s.name);
    const cur = by.get(k);
    if (cur) {
      cur.lat += s.lat;
      cur.lon += s.lon;
      cur.n++;
    } else by.set(k, { ...s, n: 1 });
  }
  return [...by.values()].map((s) => ({ name: s.name, lat: s.lat / s.n, lon: s.lon / s.n }));
}

/** Свързва мястото на снимката със спирка: точно име, иначе най-дългото съвпадение. */
function match(place: string, stops: Stop[], index: Map<string, Stop>) {
  const p = normPlace(place);
  if (!p) return null;
  const exact = index.get(p);
  if (exact) return exact;
  let best: Stop | null = null;
  let bestLen = 0;
  for (const s of stops) {
    const n = normPlace(s.name);
    if (n.length < 4 || p.length < 4) continue;
    if ((p.includes(n) || n.includes(p)) && n.length > bestLen) {
      best = s;
      bestLen = n.length;
    }
  }
  return best;
}

/** Точките за картата: спирка + снимките, направени там. */
export async function getPhotoMap(): Promise<{ markers: MapMarker[]; unmatched: number; total: number }> {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos", "lines");
  if (!hasSupabase) return { markers: [], unmatched: 0, total: 0 };
  const [stops, { data }] = await Promise.all([
    getStops(),
    createPublicClient().from("photos").select("id,place,vehicles(fleet_number)").eq("status", "approved").order("created_at", { ascending: false }).limit(5000),
  ]);
  const index = new Map(stops.map((s) => [normPlace(s.name), s]));
  const markers = new Map<string, MapMarker>();
  let unmatched = 0;
  const rows = (data ?? []) as unknown as { id: string; place: string; vehicles: { fleet_number: string } | null }[];
  for (const r of rows) {
    const s = match(r.place ?? "", stops, index);
    if (!s) {
      unmatched++;
      continue;
    }
    const m = markers.get(s.name) ?? { name: s.name, lat: s.lat, lon: s.lon, count: 0, photos: [] };
    m.count++;
    if (m.photos.length < 12) m.photos.push({ id: r.id, fleet: r.vehicles?.fleet_number ?? "" });
    markers.set(s.name, m);
  }
  return { markers: [...markers.values()], unmatched, total: rows.length };
}
