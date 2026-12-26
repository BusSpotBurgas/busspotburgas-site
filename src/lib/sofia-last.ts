// Къде е видяна последно всяка кола в София. Потокът на ЦГМ показва само колите с курс;
// щом колата тръгне към гаража, изчезва оттам, а картата я показва сива на последното ѝ място.
import type { SupabaseClient } from "@supabase/supabase-js";

const FEED = "https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions";
const KEEP = 14 * 86400;
/** кола → [час (unix), ширина, дължина, линия] */
export type Last = Record<string, [number, number, number, string]>;

type Field = number | [number, number];

/** GTFS-RT VehiclePositions (protobuf) → последни места. */
export function readPositions(u8: Uint8Array): Last {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const td = new TextDecoder();
  const read = (i: number, end: number) => {
    const o: Record<number, Field[]> = {};
    const varint = () => {
      let r = 0, m = 1, c: number;
      do {
        c = u8[i++];
        r += (c & 127) * m;
        m *= 128;
      } while (c & 128);
      return r;
    };
    while (i < end) {
      const k = varint(), w = k & 7;
      let x: Field;
      if (w === 0) x = varint();
      else if (w === 1) { x = dv.getFloat64(i, true); i += 8; }
      else if (w === 5) { x = dv.getFloat32(i, true); i += 4; }
      else if (w === 2) {
        const n = varint();
        x = [i, i + n];
        i += n;
      } else throw new Error("pb");
      (o[Math.floor(k / 8)] ??= []).push(x);
    }
    return o;
  };
  const sub = (f?: Field[]) => (Array.isArray(f?.[0]) ? read(...f[0]) : {});
  const str = (f?: Field[]) => (Array.isArray(f?.[0]) ? td.decode(u8.subarray(...f[0])) : "");
  const out: Last = {};
  for (const e of read(0, u8.length)[2] ?? []) {
    const v = sub(sub([e])[4]), p = sub(v[2]), id = str(sub(v[8])[1]);
    const ts = v[5]?.[0], lat = p[1]?.[0], lon = p[2]?.[0];
    if (!/^[A-Z]+\d+$/.test(id) || typeof ts !== "number" || typeof lat !== "number" || typeof lon !== "number" || !lat) continue;
    out[id] = [ts, +lat.toFixed(5), +lon.toFixed(5), str(sub(v[1])[5])];
  }
  return out;
}

/** По-новото място печели; забравят се колите, които не са излизали две седмици. */
export function mergeLast(old: Last, now: Last, t: number): Last {
  const out: Last = {};
  for (const id of new Set([...Object.keys(old), ...Object.keys(now)])) {
    const a = old[id], b = now[id];
    const x = !a || (b && b[0] >= a[0]) ? b : a;
    if (x[0] > t - KEEP && x[0] < t + 300) out[id] = x;
  }
  return out;
}

/** Обновява sofia/koli.json в Storage (вика се на всеки 15 минути). */
export async function rememberSofia(db: SupabaseClient) {
  const r = await fetch(FEED, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`feed ${r.status}`);
  const now = readPositions(new Uint8Array(await r.arrayBuffer()));
  if (!Object.keys(now).length) return 0; // нощем няма коли
  const box = db.storage.from("sofia");
  // само ако файлът наистина още го няма се започва от нула; при друга грешка старото не се трие
  const { data: list, error } = await box.list("", { search: "koli.json" });
  if (error) throw error;
  let old: Last = {};
  if (list.some((f) => f.name === "koli.json")) {
    const { data, error: e } = await box.download("koli.json");
    if (e) throw e;
    old = JSON.parse(await data.text());
  }
  const all = mergeLast(old, now, Date.now() / 1000);
  const { error: up } = await box.upload("koli.json", JSON.stringify(all), { contentType: "application/json", cacheControl: "60", upsert: true });
  if (up) throw up;
  return Object.keys(all).length;
}
