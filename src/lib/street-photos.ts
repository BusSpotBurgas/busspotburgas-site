import { heading, metres, turn, type LatLng, type track } from "./route-geo";

/** Ключ само за четене; без него изгледът със снимки се скрива */
export const STREET_KEY = process.env.NEXT_PUBLIC_MAPILLARY_TOKEN ?? "";

type Spot = { id: string; at: LatLng; h: number; year: number; run: number };
export type Frame = { id: string; s: number; year: number };
export type Shot = Frame & { url: string; by: string };

const cell = ([lat, lng]: LatLng, dy = 0, dx = 0) => `${Math.floor((lat * 111320) / 40) + dy},${Math.floor((lng * 82000) / 40) + dx}`;
let index: Promise<Map<string, Spot[]>> | null = null;

/** Местата на снимките до маршрутите (scripts/street-photos.mjs) */
export function streetSpots() {
  index ??= fetch("/street-photos.json")
    .then((r) => (r.ok ? (r.json() as Promise<[string, number, number, number, number, number][]>) : Promise.reject(new Error("street-photos"))))
    .then((rows) => {
      const map = new Map<string, Spot[]>();
      for (const [id, lat, lng, h, year, run] of rows) {
        const k = cell([lat, lng]);
        const list = map.get(k);
        const spot: Spot = { id, at: [lat, lng], h, year, run };
        if (list) list.push(spot);
        else map.set(k, [spot]);
      }
      return map;
    })
    .catch((e) => {
      index = null;
      throw e;
    });
  return index;
}

const GAP = 20;
/** Толкова метра важи една снимка, ако след нея няма друга */
export const REACH = 45;

/** Кадрите по маршрута: гледат напред и по възможност са от едно и също заснемане */
export function framesFor(road: ReturnType<typeof track>, spots: Map<string, Spot[]>) {
  const out: Frame[] = [];
  let run = -1;
  let from = -Infinity;
  for (let s = 0; s < road.length; s += 5) {
    if (s - from < GAP) continue;
    const p = road.at(s);
    const h = heading(road.at(s - 4), road.at(s + 10));
    let best: Spot | null = null;
    let low = Infinity;
    for (const dy of [-1, 0, 1])
      for (const dx of [-1, 0, 1])
        for (const x of spots.get(cell(p, dy, dx)) ?? []) {
          const d = metres(x.at, p);
          const a = Math.abs(turn(h, x.h));
          if (d > 14 || a > 40) continue;
          const bad = d + a * 0.25 + (2026 - x.year) * 1.2 - (x.run === run ? 12 : 0);
          if (bad < low) [low, best] = [bad, x];
        }
    if (!best || best.id === out[out.length - 1]?.id) continue;
    run = best.run;
    from = s;
    out.push({ id: best.id, s, year: best.year });
  }
  return out;
}

/** Каква част от маршрута е покрита, в проценти */
export const covered = (frames: Frame[], length: number) => Math.round((frames.reduce((sum, f, i) => sum + Math.min(REACH, (frames[i + 1]?.s ?? length) - f.s), 0) / length) * 100);

const known = new Map<string, Shot | "wait" | "none">();
/** Взима следващите кадри предварително: първо адресите наведнъж, после самите снимки */
export async function loadShots(frames: Frame[], done: () => void) {
  const fresh = frames.filter((f) => !known.has(f.id));
  if (!fresh.length) return;
  for (const f of fresh) known.set(f.id, "wait");
  try {
    const r = await fetch(`https://graph.mapillary.com/images?image_ids=${fresh.map((f) => f.id).join()}&fields=id,thumb_1024_url,creator&access_token=${encodeURIComponent(STREET_KEY)}`);
    if (!r.ok) throw new Error(String(r.status));
    const { data } = (await r.json()) as { data: { id: string; thumb_1024_url?: string; creator?: { username?: string } }[] };
    const got = new Map(data.map((d) => [d.id, d]));
    await Promise.all(
      fresh.map(async (f) => {
        const d = got.get(f.id);
        if (!d?.thumb_1024_url) return known.set(f.id, "none");
        const img = new Image();
        img.src = d.thumb_1024_url;
        try {
          await img.decode();
          known.set(f.id, { ...f, url: d.thumb_1024_url, by: d.creator?.username ?? "" });
          done();
        } catch {
          known.set(f.id, "none");
        }
      }),
    );
  } catch {
    // без мрежа: след малко ще опита пак
    setTimeout(() => fresh.forEach((f) => known.get(f.id) === "wait" && known.delete(f.id)), 4000);
  }
}
export const shotOf = (id: string) => {
  const x = known.get(id);
  return typeof x === "object" ? x : null;
};

/** Кой кадър е на това място от пътя (−1 = никой) */
export function frameAt(frames: Frame[], s: number) {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].s <= s) lo = mid;
    else hi = mid - 1;
  }
  return frames[lo] && frames[lo].s <= s + 3 && s - frames[lo].s < REACH ? lo : -1;
}
