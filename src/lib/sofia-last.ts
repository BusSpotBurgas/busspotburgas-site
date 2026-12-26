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

/** Дневник: ден → колко пъти е гледано (n) и по коя линия кои коли са карали (l). */
export type Diary = Record<string, { n: number; l: Record<string, string[]> }>;
const DAYS = 14;
const dayName = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" });
/** Денят тече от 4 до 4 ч., за да остане нощната линия при вечерта, в която е тръгнала. */
export const diaryDay = (t: number) => dayName.format((t - 4 * 3600) * 1000);

/** Добавя колите, които карат в момента; пазят се последните 14 дни. */
export function addToDiary(old: Diary, now: Last, t: number): Diary {
  const day = diaryDay(t);
  const cur = old[day] ?? { n: 0, l: {} };
  const l: Record<string, Set<string>> = Object.fromEntries(Object.entries(cur.l).map(([k, v]) => [k, new Set(v)]));
  for (const [id, [ts, , , line]] of Object.entries(now)) {
    // стар сигнал не значи, че колата още е на тази линия
    if (line && ts > t - 1800 && ts < t + 300) (l[line] ??= new Set()).add(id);
  }
  const all: Diary = { ...old, [day]: { n: cur.n + 1, l: Object.fromEntries(Object.entries(l).map(([k, v]) => [k, [...v].sort()])) } };
  const from = diaryDay(t - (DAYS - 1) * 86400);
  return Object.fromEntries(Object.entries(all).filter(([d]) => d >= from).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Чете файл от sofia/. Празно само ако файлът наистина още го няма; при друга грешка спира, за да не се изтрие старото. */
async function readBox<T extends object>(db: SupabaseClient, name: string): Promise<T> {
  const box = db.storage.from("sofia");
  const { data: list, error } = await box.list("", { search: name });
  if (error) throw error;
  if (!list.some((f) => f.name === name)) return {} as T;
  const { data, error: e } = await box.download(name);
  if (e) throw e;
  return JSON.parse(await data.text());
}

async function writeBox(db: SupabaseClient, name: string, data: object, seconds: number) {
  const { error } = await db.storage.from("sofia").upload(name, JSON.stringify(data), { contentType: "application/json", cacheControl: String(seconds), upsert: true });
  if (error) throw error;
}

/** Обновява sofia/koli.json и sofia/dnevnik.json в Storage (вика се на всеки 15 минути). */
export async function rememberSofia(db: SupabaseClient) {
  const r = await fetch(FEED, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`feed ${r.status}`);
  const now = readPositions(new Uint8Array(await r.arrayBuffer()));
  if (!Object.keys(now).length) return 0; // нощем няма коли
  const t = Date.now() / 1000;
  const [last, diary] = await Promise.allSettled([
    readBox<Last>(db, "koli.json").then(async (old) => {
      const all = mergeLast(old, now, t);
      await writeBox(db, "koli.json", all, 60);
      return Object.keys(all).length;
    }),
    readBox<Diary>(db, "dnevnik.json").then((old) => writeBox(db, "dnevnik.json", addToDiary(old, now, t), 300)),
  ]);
  if (diary.status === "rejected") console.error("dnevnik:", diary.reason);
  if (last.status === "rejected") throw last.reason;
  return last.value;
}
