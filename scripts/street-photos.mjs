// Истински снимки от улиците (Mapillary) до маршрутите → public/street-photos.json
// Пускане: node scripts/street-photos.mjs   (ключът NEXT_PUBLIC_MAPILLARY_TOKEN е в .env.local)
import fs from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";

const key = fs.readFileSync(".env.local", "utf8").match(/^NEXT_PUBLIC_MAPILLARY_TOKEN=(.*)$/m)?.[1].trim();
if (!key) throw new Error("няма NEXT_PUBLIC_MAPILLARY_TOKEN в .env.local");

const STEP = 8; // през колко метра търсим кадър
const NEAR = 14; // най-много толкова метра от пътя
const TURN = 40; // гледа напред: разлика в градуси
const Z = 14;
const KX = 111320 * Math.cos((42.5 * Math.PI) / 180);
const KY = 111320;
const m = (a, b) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX);
const head = (a, b) => (Math.atan2((b[1] - a[1]) * KX, (b[0] - a[0]) * KY) * 180) / Math.PI;
const diff = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
const tile = ([lat, lng]) => {
  const n = 2 ** Z;
  const r = (lat * Math.PI) / 180;
  return `${Math.floor(((lng + 180) / 360) * n)}/${Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n)}`;
};

// точки по маршрутите през STEP метра, с посоката на движение
const walks = [];
for (const file of ["public/lines-map.json", "public/old-lines-map.json"]) {
  if (!fs.existsSync(file)) continue;
  for (const l of JSON.parse(fs.readFileSync(file, "utf8")).lines)
    l.dirs.forEach((d, k) => {
      const pts = [];
      let left = 0;
      for (let i = 1; i < d.path.length; i++) {
        const [a, b] = [d.path[i - 1], d.path[i]];
        const len = m(a, b);
        if (!len) continue;
        const h = head(a, b);
        for (; left < len; left += STEP) pts.push({ at: [a[0] + ((b[0] - a[0]) * left) / len, a[1] + ((b[1] - a[1]) * left) / len], h });
        left -= len;
      }
      walks.push({ name: `${file.includes("old") ? "стара " : ""}${l.id}/${k}`, pts });
    });
}

// всички снимки в плочките, през които минават автобусите
const tiles = [...new Set(walks.flatMap((w) => w.pts.map((p) => tile(p.at))))];
const cells = new Map();
const cell = ([lat, lng]) => `${Math.floor((lat * KY) / 40)},${Math.floor((lng * KX) / 40)}`;
let total = 0;
const load = async (t) => {
  const [x, y] = t.split("/").map(Number);
  const r = await fetch(`https://tiles.mapillary.com/maps/vtp/mly1_computed_public/2/${Z}/${x}/${y}?access_token=${encodeURIComponent(key)}`);
  if (!r.ok) throw new Error(`плочка ${t}: ${r.status}`);
  const layer = new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer()))).layers.image;
  for (let i = 0; layer && i < layer.length; i++) {
    const f = layer.feature(i);
    const [lng, lat] = f.toGeoJSON(x, y, Z).geometry.coordinates;
    const p = f.properties;
    total++;
    if (p.compass_angle === undefined || p.is_pano) continue;
    const c = cell([lat, lng]);
    cells.set(c, [...(cells.get(c) ?? []), { id: String(p.id), at: [lat, lng], h: p.compass_angle, year: new Date(p.captured_at).getFullYear(), run: p.sequence_id }]);
  }
};
for (let i = 0; i < tiles.length; i += 6) await Promise.all(tiles.slice(i, i + 6).map(load));

const kept = new Map();
for (const w of walks) {
  let hit = 0;
  let run = null;
  for (const p of w.pts) {
    let best = null;
    for (const dy of [-40, 0, 40])
      for (const dx of [-40, 0, 40])
        for (const s of cells.get(cell([p.at[0] + dy / KY, p.at[1] + dx / KX])) ?? []) {
          const d = m(s.at, p.at);
          const a = diff(s.h, p.h);
          if (d > NEAR || a > TURN) continue;
          const bad = d + a * 0.25 + (2026 - s.year) * 1.2 - (s.run === run ? 12 : 0); // едно заснемане = плавно пътуване
          if (!best || bad < best.bad) best = { ...s, bad };
        }
    if (best) {
      hit++;
      run = best.run;
      kept.set(best.id, best);
    }
  }
  w.share = Math.round((hit / w.pts.length) * 100);
}
const runs = new Map();
const list = [...kept.values()].sort((a, b) => a.at[0] - b.at[0]);
fs.writeFileSync("public/street-photos.json", JSON.stringify(list.map((s) => [s.id, +s.at[0].toFixed(5), +s.at[1].toFixed(5), Math.round(s.h + 360) % 360, s.year, runs.get(s.run) ?? runs.set(s.run, runs.size).size - 1])));
const years = {};
for (const s of list) years[s.year] = (years[s.year] ?? 0) + 1;
console.log(`плочки ${tiles.length}, снимки ${total}, избрани ${list.length}, ${Math.round(fs.statSync("public/street-photos.json").size / 1024)} КБ`, years);
console.log(walks.map((w) => `${w.name}:${w.share}%`).join("  "));
