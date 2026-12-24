// Прави картата на линиите: спирки + път по улиците за всяка посока → public/lines-map.json
// Спирките са от livetransport.eu (както в import-livetransport.mjs), пътят между тях се смята от OSRM по OpenStreetMap.
// Пуска се на ръка, когато се смени маршрут:  npm run lines:map
import { writeFileSync } from "node:fs";
import { busRoad, getJson, sleep } from "./lines-geo.mjs";

const API = "https://next.livetransport.eu/burgas";
const dow = (d) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00:00Z`).getUTCDay();

const { routes } = await getJson(`${API}/data`);
const own = routes.filter((r) => r[2] === "default");
const stops = {};
const lines = [];

for (const r of own) {
  // Първият ден, в който линията се движи: делник, после събота и неделя
  const first = await getJson(`${API}/timetable/route/${encodeURIComponent(r[0])}`);
  const dates = [(x) => x >= 1 && x <= 4, (x) => x === 6, (x) => x === 0].map((t) => first.dates.find((d) => t(dow(d))));
  let day = null;
  for (const date of dates) {
    if (!date) continue;
    await sleep(150);
    const t = await getJson(`${API}/timetable/route/${encodeURIComponent(r[0])}?date=${date}`);
    if (t.directions?.some((d) => d.trips.length)) { day = t; break; }
  }
  if (!day) { console.warn(`${r[5]}: няма курсове`); continue; }

  // Същият ред и същите две посоки като в import-livetransport.mjs
  const dirs = new Map();
  for (const d of day.directions) {
    const key = `${day.headsigns[d.headsign]?.bg ?? ""}|${d.stops[0][0][3].bg}`;
    if (!dirs.has(key) || dirs.get(key).d.stops.length < d.stops.length) dirs.set(key, { key, head: day.headsigns[d.headsign] ?? null, d });
  }
  const out = [];
  for (const { head, d } of [...dirs.values()].slice(0, 2)) {
    const list = d.stops.map((s) => s[0]);
    for (const s of list) stops[s[0]] ??= { bg: s[3].bg, en: s[3].en ?? s[3].bg, at: [+s[5][0].toFixed(5), +s[5][1].toFixed(5)] };
    // Колко минути след тръгването е на всяка спирка (средно). null = не всички курсове спират там.
    const min = list.map((_, i) => {
      const v = d.trips.filter((t) => t[2][0] != null && t[2][i] != null).map((t) => t[2][i] - t[2][0]).sort((a, b) => a - b);
      return v.length >= d.trips.length * 0.9 ? Math.round(v[v.length >> 1] / 60) : null;
    });
    await sleep(1100); // общият сървър на OSRM: до 1 заявка в секунда
    const { path, km, straight, cut } = await busRoad(list.map((s) => s[5]), list.map((s) => s[0]));
    out.push({ to: { bg: head?.bg ?? null, en: head?.en ?? null }, stops: list.map((s) => s[0]), min, km, path });
    console.log(r[5].padEnd(4), String(list.length).padStart(3), "спирки", String(km).padStart(5), "км", String(path.length).padStart(4), "точки", cut ? `махнати връщания: ${cut}` : "", min.includes(null) ? `(${min.filter((x) => x == null).length} не винаги)` : "", straight.length ? `прави: ${JSON.stringify(straight)}` : "");
  }
  lines.push({ id: r[5], color: r[4], dirs: out });
}

const file = { made: new Date().toISOString().slice(0, 10), stops, lines };
writeFileSync("public/lines-map.json", JSON.stringify(file));
console.log(`Готово ✔ ${lines.length} линии, ${Object.keys(stops).length} спирки, ${(JSON.stringify(file).length / 1024).toFixed(0)} KB`);
