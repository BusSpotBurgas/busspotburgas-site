import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { allRows } from "./all-rows";
import { hasSupabase } from "./supabase/env";
import { createPublicClient } from "./supabase/server";
import { checkTrip, type TripWarning, type Trips } from "./trip-check";
import lineStreets from "@/data/line-streets.json";
import linesMap from "../../public/lines-map.json";

export type MapMarker = { name: string; lat: number; lon: number; count: number; photos: { id: string; fleet: string }[] };
type Stop = { name: string; lat: number; lon: number };
export type Unplaced = { id: string; place: string; fleet: string };

/** Съкращения → пълно име (за да се срещнат „М. рудник, бл. 446“ и „Меден рудник бл.446“). */
const ABBR: [RegExp, string][] = [
  [/(^|\s)м\s*рудник/g, "$1меден рудник"],
  [/(^|\s)д\s*езерово/g, "$1долно езерово"],
  [/(^|\s)г\s*езерово/g, "$1горно езерово"],
  [/(^|\s)блок(?=\s|\d|$)/g, "$1бл"],
  [/(^|\s)бл(?=\d)/g, "$1бл "],
];

/** „Спирка „Опера““, „ОПЕРА.“ → „опера“ – за сравняване на мястото със спирките. */
export const normPlace = (s: string) => {
  let p = s
    .toLowerCase()
    .replace(/[„“”″"'.,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [re, to] of ABBR) p = p.replace(re, to);
  return (
    p
      // \b не работи с кирилица – затова границите са интервали
      .replace(/(^|\s)(спирка|сп|до|при|на|ул|улица|бул|булевард|пл|площад|кв|жк|ж к|гр|проф|професор)(?=\s|$)/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
};

/**
 * Места извън спирките (координати от OpenStreetMap) + имена на квартали → най-близката им спирка.
 * Първото име е това, което се показва на картата; останалите са други начини да се напише.
 */
const PLACES: { names: string[]; lat: number; lon: number }[] = [
  // точката е там, където спотърите сами са я слагали (южно от Меден рудник); по-дългото име печели пред „депо“ на автобусния гараж
  { names: ["Тролейбусно депо", "тролейбусно депо", "тролейбусен гараж", "депо тролейбуси", "тролейбусите депо", "тролейбусно депо бургасбус", "депо на тролейбусите"], lat: 42.44721, lon: 27.41932 },
  { names: ["Гараж БургасБус", "гараж", "гаража", "депо", "депото", "автобусно депо", "автобусен гараж", "бургасбус гараж", "гараж бургасбус", "депо бургасбус", "бургасбус депо"], lat: 42.49539, lon: 27.45527 },
  { names: ["пл. „Царица Йоанна“", "царица йоанна"], lat: 42.49133, lon: 27.47473 },
  { names: ["бул. „Проф. Яким Якимов“", "яким якимов"], lat: 42.52378, lon: 27.44601 },
  { names: ["Твърдица", "твърдица"], lat: 42.41004, lon: 27.45812 },
  { names: ["Меден рудник", "меден рудник", "кметство меден рудник", "билла меден рудник"], lat: 42.4585, lon: 27.4189 },
  { names: ["Лозово", "лозово"], lat: 42.533, lon: 27.409 },
  { names: ["Черно море", "черно море"], lat: 42.6112, lon: 27.4883 },
  { names: ["Изгрев", "изгрев"], lat: 42.5293, lon: 27.4594 },
  { names: ["Славейков", "славейков"], lat: 42.5196, lon: 27.4386 },
  { names: ["Сарафово", "сарафово"], lat: 42.5618, lon: 27.5202 },
];

// ── Улиците, по които минават линиите (scripts/line-streets.mjs) ──
const STREETS = lineStreets as unknown as { lines: Record<string, string[]>; short: Record<string, string[]>; at: Record<string, [number, number]> };
export const STREET_NAMES = Object.keys(STREETS.at);
/** „бул. Стефан Стамболов“ е улица, а не спирката „Стефан Стамболов“ */
const isStreet = (s: string) => /^\s*(бул|ул|улица|булевард)[\s.]/i.test(s);
const streetAt = new Map(STREET_NAMES.map((n) => [normPlace(n), { name: n, lat: STREETS.at[n][0], lon: STREETS.at[n][1] }]));
const luiza = streetAt.get("княгиня мария луиза");
if (luiza) streetAt.set("мария луиза", luiza); // така я пишат всички
/** По коя улица кара линията (и съвсем за малко) */
const lineStreetKeys = (id: string) => (STREETS.lines[id] ? new Set([...STREETS.lines[id], ...(STREETS.short[id] ?? [])].map(normPlace)) : null);

const PATHS = new Map((linesMap as unknown as { lines: { id: string; dirs: { path: [number, number][] }[] }[] }).lines.map((l) => [l.id, l.dirs.map((d) => d.path)]));
/** Метри от точка до пътя на линията; без път – безкрайност */
function metresToLine(id: string, p: { lat: number; lon: number }) {
  let best = Infinity;
  for (const path of PATHS.get(id) ?? [])
    for (let i = 1; i < path.length; i++) {
      const ax = (path[i - 1][0] - p.lat) * 111320;
      const ay = (path[i - 1][1] - p.lon) * 82000;
      const vx = (path[i][0] - path[i - 1][0]) * 111320;
      const vy = (path[i][1] - path[i - 1][1]) * 82000;
      const len = vx * vx + vy * vy;
      const t = len ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / len)) : 0;
      best = Math.min(best, Math.hypot(ax + t * vx, ay + t * vy));
    }
  return best;
}
/** Минава ли линията покрай спирката, без да спира на нея: до 120 м от пътя ѝ или по едноименната улица */
const passesBy = (id: string, stop: Stop) => Boolean(lineStreetKeys(id)?.has(normPlace(stop.name))) || metresToLine(id, stop) <= 120;

/** Имената на известните места (без спирките) – за подсказките при качване. */
export const PLACE_NAMES = PLACES.map((p) => p.names[0]);

/** Разстояние между думи (колко букви трябва да се сменят) – за правописни грешки („Медед Рудник“). */
function dist(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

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

export type PlaceGroup = { to: string; right: number; items: { place: string; n: number; sure: boolean }[] };

/** 🧹 За админа: места, написани различно, събрани към правилното име. „sure“ = разлика само в съкращения, кавички, букви. */
export function placeGroups(rows: { place: string; n: number }[], stops: Stop[]): PlaceGroup[] {
  const idx = buildIndex(stops);
  const count = new Map(rows.map((r) => [r.place, r.n]));
  const by = new Map<string, PlaceGroup>();
  for (const r of rows) {
    const at = match(r.place, idx);
    if (!at || at.name === r.place) continue;
    const g = by.get(at.name) ?? { to: at.name, right: count.get(at.name) ?? 0, items: [] };
    const key = normPlace(r.place);
    // улица, която не познаваме, не е едноименната спирка или квартал
    const mixed = isStreet(r.place) && !isStreet(at.name);
    const typo = key.length >= 6 && dist(key, normPlace(at.name)) === 1 && !/\d/.test(key);
    g.items.push({ ...r, sure: !mixed && (typo || key === normPlace(at.name) || (isStreet(at.name) && streetAt.get(key)?.name === at.name)) });
    by.set(at.name, g);
  }
  const sure = (g: PlaceGroup) => g.items.filter((i) => i.sure).reduce((s, i) => s + i.n, 0);
  for (const g of by.values()) g.items.sort((a, b) => Number(b.sure) - Number(a.sure) || b.n - a.n);
  return [...by.values()].sort((a, b) => sure(b) - sure(a) || a.to.localeCompare(b.to, "bg"));
}

export type LinePlaces = Record<string, { stops: string[]; by: string[]; streets: string[] }>;

/** За качването: спирките на всяка линия подред, спирките, покрай които минава, и улиците ѝ. */
export async function getLinePlaces(): Promise<LinePlaces> {
  "use cache";
  cacheLife("hours");
  cacheTag("lines");
  if (!hasSupabase) return {};
  const [{ data }, stops] = await Promise.all([
    createPublicClient().from("transit_directions").select("line_id,stops").order("line_id").order("direction"),
    getStops(),
  ]);
  const out: LinePlaces = {};
  for (const d of (data ?? []) as { line_id: string; stops: string[] }[]) {
    const l = (out[d.line_id] ??= { stops: [], by: [], streets: STREETS.lines[d.line_id] ?? [] });
    for (const s of d.stops ?? []) if (!l.stops.includes(s)) l.stops.push(s);
  }
  for (const [id, l] of Object.entries(out)) {
    const own = new Set(l.stops.map(normPlace));
    l.by = stops.filter((s) => !own.has(normPlace(s.name)) && passesBy(id, s)).map((s) => s.name).sort((a, b) => a.localeCompare(b, "bg"));
  }
  return out;
}

/** Всички имена, по които може да се познае място: спирки + известни места (с другите им имена). */
function buildIndex(stops: Stop[]) {
  const entries: { key: string; at: Stop }[] = stops.map((s) => ({ key: normPlace(s.name), at: s }));
  for (const p of PLACES) {
    const at = { name: p.names[0], lat: p.lat, lon: p.lon };
    for (const n of p.names) entries.push({ key: normPlace(n), at });
  }
  return { entries, exact: new Map(entries.map((e) => [e.key, e.at])) };
}

/** Свързва мястото на снимката със спирка/място: точно име → най-дългото съвпадение → почти същото (грешка в буква). */
function match(place: string, idx: ReturnType<typeof buildIndex>) {
  const p = normPlace(place);
  if (!p) return null;
  const street = streetAt.get(p);
  if (street && isStreet(place)) return street;
  const exact = idx.exact.get(p) ?? street;
  if (exact) return exact;
  let best: Stop | null = null;
  let bestLen = 0;
  for (const { key, at } of idx.entries) {
    if (key.length < 5 || p.length < 5) continue;
    if ((p.includes(key) || key.includes(p)) && key.length > bestLen) {
      best = at;
      bestLen = key.length;
    }
  }
  if (best) return best;
  // правописна грешка: до 1 буква на 6, сравнено с цялото име
  let near: Stop | null = null;
  let nearD = 99;
  for (const { key, at } of idx.entries) {
    if (key.length < 6) continue;
    const d = dist(p, key);
    if (d <= Math.floor(key.length / 6) && d < nearD) {
      near = at;
      nearD = d;
    }
  }
  return near;
}

/** Точките за картата: точка от спотъра/админа или спирка/място по името + снимките там. */
export async function getPhotoMap(): Promise<{ markers: MapMarker[]; unmatched: number; total: number; unplaced: Unplaced[] }> {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos", "lines");
  if (!hasSupabase) return { markers: [], unmatched: 0, total: 0, unplaced: [] };
  const [stops, rows] = await Promise.all([
    getStops(),
    allRows<{ id: string; place: string; lat: number | null; lon: number | null; vehicles: { fleet_number: string } | null }>((a, b) =>
      createPublicClient().from("photos").select("id,place,lat,lon,vehicles(fleet_number)").eq("status", "approved").order("created_at", { ascending: false }).order("id").range(a, b)
    ),
  ]);
  const idx = buildIndex(stops);
  const markers = new Map<string, MapMarker>();
  const unplaced: Unplaced[] = [];
  for (const r of rows) {
    const fleet = r.vehicles?.fleet_number ?? "";
    // Отбелязана точка на картата – най-точното; иначе по името на мястото
    const s: Stop | null = r.lat != null && r.lon != null ? { name: (r.place ?? "").trim() || "📍", lat: r.lat, lon: r.lon } : match(r.place ?? "", idx);
    if (!s) {
      unplaced.push({ id: r.id, place: r.place ?? "", fleet });
      continue;
    }
    const key = `${s.name}|${s.lat.toFixed(4)}|${s.lon.toFixed(4)}`;
    const m = markers.get(key) ?? { name: s.name, lat: s.lat, lon: s.lon, count: 0, photos: [] };
    m.count++;
    if (m.photos.length < 12) m.photos.push({ id: r.id, fleet });
    markers.set(key, m);
  }
  return { markers: [...markers.values()], unmatched: unplaced.length, total: rows.length, unplaced };
}

export type LineWarning = { kind: "no_line"; line: string } | { kind: "not_on_line"; line: string; stop: string };

/** ⏰ Снимана ли е колата, когато линията няма курс? Според часа, записан в самата снимка. */
export async function tripWarnings(items: { id: string; line: string; takenAt: string }[]): Promise<Map<string, TripWarning>> {
  const out = new Map<string, TripWarning>();
  if (!hasSupabase || !items.length) return out;
  const { data } = await createPublicClient().from("transit_directions").select("line_id,weekday,saturday,sunday");
  const dirs = new Map<string, Trips[]>();
  for (const d of (data ?? []) as ({ line_id: string } & Trips)[]) {
    const k = normLine(d.line_id);
    dirs.set(k, [...(dirs.get(k) ?? []), { weekday: d.weekday ?? [], saturday: d.saturday ?? [], sunday: d.sunday ?? [] }]);
  }
  const ride = new Map((linesMap as unknown as { lines: { id: string; dirs: { min: (number | null)[] }[] }[] }).lines.map((l) => [normLine(l.id), Math.max(0, ...l.dirs.flatMap((d) => d.min.map((m) => m ?? 0)))]));
  for (const it of items) {
    const k = normLine(it.line);
    const d = dirs.get(k);
    const w = d && checkTrip(it.line.trim(), d, ride.get(k) || 60, it.takenAt);
    if (w) out.set(it.id, w);
  }
  return out;
}

/** „b1“, „7a“ (латиница) → „Б1“, „7А“ – както са линиите в разписанията. */
export const normLine = (s: string) =>
  s
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[ABTHOEKMPCX]/g, (c) => ({ A: "А", B: "Б", T: "Т", H: "Н", O: "О", E: "Е", K: "К", M: "М", P: "Р", C: "С", X: "Х" })[c] ?? c);

/**
 * За опашката на админа: съмнителна линия/място.
 * – „no_line“: линия с цифра, която я няма в разписанията (напр. 5);
 * – „not_on_line“: мястото е спирка или улица, а линията изобщо не минава оттам.
 *   Не е нужно да спира: стига пътят ѝ да е покрай спирката или по същата улица.
 * Мълчи, когато не може да се каже със сигурност (служебен рейс, гараж, непознато място).
 */
export async function lineWarnings(items: { id: string; line: string; place: string }[]): Promise<Map<string, LineWarning>> {
  const out = new Map<string, LineWarning>();
  if (!hasSupabase || !items.length) return out;
  const db = createPublicClient();
  const [{ data: lines }, stops] = await Promise.all([db.from("transit_lines").select("id"), getStops()]);
  const known = new Map(((lines ?? []) as { id: string }[]).map((l) => [normLine(l.id), l.id]));
  const want = [...new Set(items.map((i) => known.get(normLine(i.line))).filter((x): x is string => Boolean(x)))];
  const { data: dirs } = want.length ? await db.from("transit_directions").select("line_id,stops").in("line_id", want) : { data: [] };
  const lineStops = new Map<string, Set<string>>();
  for (const d of (dirs ?? []) as { line_id: string; stops: string[] }[]) {
    const set = lineStops.get(d.line_id) ?? new Set<string>();
    for (const s of d.stops ?? []) set.add(normPlace(s));
    lineStops.set(d.line_id, set);
  }
  const idx = buildIndex(stops);
  const stopKeys = new Set(stops.map((s) => normPlace(s.name)));
  for (const it of items) {
    const n = normLine(it.line);
    if (!/\d/.test(n)) continue; // „ЗА ГАРАЖ“, „-“, „депо“ – не се проверява
    const id = known.get(n);
    if (!id) {
      out.set(it.id, { kind: "no_line", line: it.line.trim() });
      continue;
    }
    if (isStreet(it.place)) {
      const street = streetAt.get(normPlace(it.place));
      const own = lineStreetKeys(id);
      if (street && own && !own.has(normPlace(street.name))) out.set(it.id, { kind: "not_on_line", line: id, stop: street.name });
      continue;
    }
    const set = lineStops.get(id);
    if (!set?.size) continue; // няма данни за спирките на линията
    const at = match(it.place, idx);
    if (!at || !stopKeys.has(normPlace(at.name))) continue; // непознато място или не е спирка (гараж, квартал)
    if (!set.has(normPlace(at.name)) && !passesBy(id, at)) out.set(it.id, { kind: "not_on_line", line: id, stop: at.name });
  }
  return out;
}
