// Тегли линиите и разписанията на Бургасбус от livetransport.eu и ги записва в Supabase.
// Само Бургасбус – линиите на Айтос Автотранспорт се пропускат.
// Употреба:  npm run lines:live  [-- --dry]
// Ключовете се четат от .env.local (никога не влизат в git).
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const API = "https://next.livetransport.eu/burgas";
const dry = process.argv.includes("--dry");

// Ръчни бележки към някои линии (показват се над часовете)
const NOTES = {
  "15": "Към Сарафово минава през Летището, към Бургас – не.",
  "15А": "Към Бургас минава през Летището, към Сарафово – не.",
  "Н": "Нощна линия.",
};

const get = async (path) => {
  const r = await fetch(`${API}/${path}`, { headers: { "User-Agent": "busspot-timetable-import" } });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hm = (s) => {
  s = ((s % 86400) + 86400) % 86400;
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
};
const dow = (d) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00:00Z`).getUTCDay();

const { routes, stops: allStops } = await get("data");
const own = routes.filter((r) => r[2] === "default"); // „aytos“ = Айтос Автотранспорт
console.log(`Линии на Бургасбус: ${own.length} (пропуснати ${routes.length - own.length} на други превозвачи)`);

// Спирките на Бургасбус с координати (за картата на снимките)
const ownIds = new Set(own.map((r) => r[0]));
const stops = (allStops ?? [])
  .filter((x) => Array.isArray(x[7]) && x[7].some((rid) => ownIds.has(rid)) && Array.isArray(x[5]))
  .map((x) => ({ id: String(x[0]).slice(0, 20), name: String(x[3]?.bg ?? x[3]).slice(0, 80), lat: Number(x[5][0]), lon: Number(x[5][1]) }))
  .filter((x) => x.name && Number.isFinite(x.lat) && Number.isFinite(x.lon));
console.log(`Спирки: ${stops.length}`);

// Кои дати да вземем: един делник (пон–чет), събота и неделя от следващите 7 дни
const first = await get(`timetable/route/${encodeURIComponent(own[0][0])}`);
// Празниците се карат по неделното разписание – не бива да минат за делник
const HOLIDAYS = new Set(["0101", "0303", "0501", "0506", "0524", "0906", "0922", "1224", "1225", "1226"]);
const pick = (test) => first.dates.find((d) => test(dow(d)) && !HOLIDAYS.has(d.slice(4))) ?? first.dates.find((d) => test(dow(d)));
const DAYS = { weekday: pick((x) => x >= 1 && x <= 4), saturday: pick((x) => x === 6), sunday: pick((x) => x === 0) };
console.log("Дати:", DAYS);

const kindOf = (r) => (r[3] === 11 ? "trolley" : /^Б\d/.test(r[5]) ? "express" : "bus");
const lines = [];
const directions = [];

for (const r of own) {
  const id = r[5];
  const dirs = new Map();
  for (const [day, date] of Object.entries(DAYS)) {
    const t = await get(`timetable/route/${encodeURIComponent(r[0])}?date=${date}`);
    await sleep(150); // не товарим чуждия сървър
    for (const d of t.directions ?? []) {
      const stops = d.stops.map((s) => s[0][3].bg);
      const key = `${t.headsigns[d.headsign]?.bg ?? ""}|${stops[0]}`;
      if (!dirs.has(key)) dirs.set(key, { headsign: t.headsigns[d.headsign]?.bg ?? null, stops, weekday: new Set(), saturday: new Set(), sunday: new Set() });
      const dir = dirs.get(key);
      if (stops.length > dir.stops.length) dir.stops = stops;
      for (const trip of d.trips) {
        const s = trip[2].find((x) => x != null);
        if (s != null) dir[day].add(hm(s));
      }
    }
  }
  lines.push({ id, kind: kindOf(r), name: r[6].bg.replace(/ — /g, " – "), notes: NOTES[id] ?? null });
  [...dirs.values()].slice(0, 2).forEach((d, i) => {
    // След полунощ (нощна линия) – подреждаме от 04:00 нататък
    const sort = (set) => [...set].sort((a, b) => ((a < "04:00" ? "1" : "0") + a).localeCompare((b < "04:00" ? "1" : "0") + b));
    directions.push({ line_id: id, direction: i, headsign: d.headsign, stops: d.stops, weekday: sort(d.weekday), saturday: sort(d.saturday), sunday: sort(d.sunday) });
    console.log(`${id.padEnd(4)} ${d.stops[0].slice(0, 22).padEnd(22)} → ${(d.headsign ?? "").slice(0, 22).padEnd(22)} ${d.weekday.size}/${d.saturday.size}/${d.sunday.size}`);
  });
  if (dirs.size > 2) console.warn(`  ! ${id}: ${dirs.size} посоки, взети са първите 2`);
}

const order = { bus: 0, express: 1, trolley: 2 };
const num = (id) => parseInt(id.replace(/^\D+/, ""), 10) || 999;
lines.sort((a, b) => order[a.kind] - order[b.kind] || num(a.id) - num(b.id) || a.id.localeCompare(b.id));
lines.forEach((l, i) => Object.assign(l, { sort_order: i, updated_at: new Date().toISOString() }));

// Ако източникът върне празно или наполовина, старите разписания остават
if (lines.length < 15 || directions.length < 25 || stops.length < 150) {
  console.error(`Подозрително малко данни (${lines.length} линии, ${directions.length} посоки, ${stops.length} спирки) – нищо не е променено.`);
  process.exit(1);
}

if (dry) process.exit(0);

// На компютъра – от .env.local; в GitHub Actions – от тайните (secrets) на хранилището
const env = existsSync(".env.local") ? Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
) : process.env;
if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
  console.error("Липсват NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY");
  process.exit(1);
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const must = ({ error }, what) => {
  if (error) {
    console.error(what, error.message);
    process.exit(1);
  }
};
must(await db.from("transit_lines").delete().neq("id", ""), "delete");
must(await db.from("transit_lines").insert(lines), "lines");
must(await db.from("transit_directions").insert(directions), "directions");
must(await db.from("transit_stops").delete().neq("id", ""), "delete stops");
for (let i = 0; i < stops.length; i += 500) must(await db.from("transit_stops").insert(stops.slice(i, i + 500)), "stops");
must(
  await db.from("transit_meta").upsert([
    { key: "imported_at", value: new Date().toISOString() },
    { key: "source", value: "Бургасбус, чрез livetransport.eu" },
  ]),
  "meta"
);
console.log(`Готово ✔ ${lines.length} линии, ${directions.length} посоки`);
