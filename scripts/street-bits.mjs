// Дървета, светофари и улични лампи до маршрутите (OpenStreetMap) → public/street-bits.json, за 3D пътуването.
// node scripts/street-bits.mjs <отговор-от-overpass.json>
import { readFileSync, writeFileSync } from "node:fs";

const { elements } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { lines } = JSON.parse(readFileSync("public/lines-map.json", "utf8"));
const d = (a, b) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 82000);
// маршрутите на точки през ~15 м
const road = [];
for (const l of lines) for (const x of l.dirs) x.path.forEach((p, i) => {
  if (!i) return road.push(p);
  const q = x.path[i - 1];
  const n = Math.ceil(d(p, q) / 15);
  for (let k = 1; k <= n; k++) road.push([q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n]);
});
const near = (p) => road.some((r) => d(p, r) < 80);
const round = (p) => p.map((x) => +x.toFixed(6));
const out = { trees: [], lights: [], lamps: [] };
for (const e of elements) {
  if (e.type === "way") {
    const g = e.geometry.map((p) => [p.lat, p.lon]);
    for (let i = 1; i < g.length; i++) {
      const n = Math.max(1, Math.round(d(g[i], g[i - 1]) / 9));
      for (let k = 0; k < n; k++) out.trees.push([g[i - 1][0] + ((g[i][0] - g[i - 1][0]) * k) / n, g[i - 1][1] + ((g[i][1] - g[i - 1][1]) * k) / n]);
    }
  } else out[e.tags.natural === "tree" ? "trees" : e.tags.highway === "traffic_signals" ? "lights" : "lamps"].push([e.lat, e.lon]);
}
for (const k in out) out[k] = out[k].filter(near).map(round);
writeFileSync("public/street-bits.json", JSON.stringify(out));
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
