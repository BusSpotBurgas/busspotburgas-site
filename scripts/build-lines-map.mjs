// Прави картата на линиите: спирки + път по улиците за всяка посока → public/lines-map.json
// Спирките са от livetransport.eu (както в import-livetransport.mjs), пътят между тях се смята от OSRM по OpenStreetMap.
// Пуска се на ръка, когато се смени маршрут:  npm run lines:map
import { writeFileSync } from "node:fs";

const API = "https://next.livetransport.eu/burgas";
const OSRM = "https://router.project-osrm.org/route/v1/driving";
const UA = { "User-Agent": "busspot-timetable-import" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (url) => {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: UA }).catch(() => null);
    if (r?.ok) return r.json();
    if (i === 3) throw new Error(`${url.slice(0, 90)}: ${r?.status ?? "няма връзка"}`);
    await sleep(1500 * (i + 1));
  }
};
const dow = (d) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T12:00:00Z`).getUTCDay();

const metres = ([a, b], [c, d]) => Math.hypot((c - a) * 111320, (d - b) * 111320 * Math.cos((a * Math.PI) / 180));

/** Маха излишните точки (Douglas–Peucker), отклонение до `tol` метра. */
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const k = Math.cos((a[0] * Math.PI) / 180);
  const [bx, by] = [(b[1] - a[1]) * k, b[0] - a[0]];
  const len2 = bx * bx + by * by;
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = [(pts[i][1] - a[1]) * k, pts[i][0] - a[0]];
    const t = len2 ? Math.max(0, Math.min(1, (px * bx + py * by) / len2)) : 0;
    const d = Math.hypot(px - t * bx, py - t * by) * 111320;
    if (d > far) [far, at] = [d, i];
  }
  if (far <= tol) return [a, b];
  return [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
}

/**
 * Маха „отиване и връщане“ по същата улица: OSRM ги прави, когато спирката се падне към отсрещното платно.
 * Ако на отсечката има спирка (истинско отклонение), тя остава.
 */
function cutSpurs(path, stopsAt) {
  const p = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const n = Math.max(1, Math.ceil(metres(a, b) / 10));
    for (let k = 1; k <= n; k++) p.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  let cut = 0;
  const out = [];
  for (let i = 0; i < p.length; i++) {
    out.push(p[i]);
    let len = 0, skip = 0;
    for (let j = i + 1; j < p.length && len < 1800; j++) {
      len += metres(p[j - 1], p[j]);
      if (len < 80 || metres(p[i], p[j]) > 22) continue;
      // Връща ли се по същата улица: всяка точка от първата половина има близка във втората
      const mid = (i + j) >> 1;
      let same = true;
      for (let k = i; k < mid && same; k += 2) same = metres(p[k], p[i + j - k]) < 30;
      if (!same) continue;
      const seg = p.slice(i, j + 1);
      if (stopsAt.some((s) => metres(s, p[i]) > 45 && seg.some((q) => metres(q, s) < 35) && ![...p.slice(Math.max(0, i - 200), i), ...p.slice(j, j + 200)].some((q) => metres(q, s) < 35))) continue;
      skip = j;
    }
    if (skip) { cut++; i = skip; }
  }
  return { path: out, cut };
}

/** Пътят по улиците. Ако между две спирки излиза голяма обиколка (автобусна алея, грешна страна), остава права линия. */
async function road(coords) {
  const r = await getJson(`${OSRM}/${coords.map(([a, b]) => `${b},${a}`).join(";")}?overview=false&steps=true&geometries=geojson`);
  const out = [];
  const straight = [];
  r.routes[0].legs.forEach((leg, i) => {
    const air = metres(coords[i], coords[i + 1]);
    if (leg.distance > air * 2.2 + 250) {
      straight.push([i, Math.round(leg.distance), Math.round(air)]);
      out.push(coords[i], coords[i + 1]);
    } else for (const s of leg.steps) for (const [lon, lat] of s.geometry.coordinates) out.push([lat, lon]);
  });
  const { path, cut } = cutSpurs(out, coords);
  const km = path.reduce((n, p, i) => (i ? n + metres(path[i - 1], p) : 0), 0) / 1000;
  return { path: simplify(path, 4).map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]), km: +km.toFixed(1), straight, cut };
}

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
    const { path, km, straight, cut } = await road(list.map((s) => s[5]));
    out.push({ to: { bg: head?.bg ?? null, en: head?.en ?? null }, stops: list.map((s) => s[0]), min, km, path });
    console.log(r[5].padEnd(4), String(list.length).padStart(3), "спирки", String(km).padStart(5), "км", String(path.length).padStart(4), "точки", cut ? `махнати връщания: ${cut}` : "", min.includes(null) ? `(${min.filter((x) => x == null).length} не винаги)` : "", straight.length ? `прави: ${JSON.stringify(straight)}` : "");
  }
  lines.push({ id: r[5], color: r[4], dirs: out });
}

const file = { made: new Date().toISOString().slice(0, 10), stops, lines };
writeFileSync("public/lines-map.json", JSON.stringify(file));
console.log(`Готово ✔ ${lines.length} линии, ${Object.keys(stops).length} спирки, ${(JSON.stringify(file).length / 1024).toFixed(0)} KB`);
