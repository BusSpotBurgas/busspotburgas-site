// По кои улици минава всяка линия → src/data/line-streets.json (за качването и за проверката „линията минава ли оттук“).
// Имената са от OpenStreetMap, пътят – от public/lines-map.json. Пуска се на ръка след  npm run lines:map:
//   node scripts/line-streets.mjs <отговор-от-overpass.json>
// Заявка: [out:json][bbox:42.38,27.33,42.68,27.57];way[highway~"^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|busway)(_link)?$"][name];out tags geom;
import { readFileSync, writeFileSync } from "node:fs";

const { elements } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { lines } = JSON.parse(readFileSync("public/lines-map.json", "utf8"));
const xy = (p) => [p[0] * 111320, p[1] * 82000];
const NEAR = 14; // м от оста на улицата
const MIN = 90; // толкова метра по улицата, за да се брои (пресичане не е минаване)

const nice = (n) => {
  const s = n.replace(/\s+/g, " ").trim();
  if (/^(бул|ул|пл)\.\s?/i.test(s)) return s.replace(/^(бул|ул|пл)\.\s*/i, (m) => m.trim().toLowerCase() + " ");
  if (/^(булевард|улица|площад)\s/i.test(s)) return s.replace(/^булевард/i, "бул.").replace(/^улица/i, "ул.").replace(/^площад/i, "пл.");
  return /^(автомагистрала|път)\s/i.test(s) || /^\d+$/.test(s) ? s : `ул. ${s}`;
};
// една и съща улица понякога е записана и с „бул.“, и без – булевардът печели
const all = elements.filter((e) => e.type === "way" && e.geometry && !/^\d+$/.test(e.tags.name) && e.tags.name !== "Петко Р"); // недописано име в OpenStreetMap
// В OpenStreetMap тези булеварди са без „бул.“; спотърите ги пишат така
const BUL = ["Иван Вазов", "Сан Стефано", "Христо Ботев", "Княгиня Мария Луиза", "Проф. Яким Якимов", "Янко Комитов", "Тодор Александров"];
const bul = new Set([...BUL, ...all.map((e) => nice(e.tags.name)).filter((n) => n.startsWith("бул. ")).map((n) => n.slice(5))]);
const name = (n) => { const s = nice(n); return s.startsWith("ул. ") && bul.has(s.slice(4)) ? `бул. ${s.slice(4)}` : s; };

const cell = (x, y) => `${Math.floor(x / 50)},${Math.floor(y / 50)}`;
const grid = new Map();
for (const e of all) {
  const g = e.geometry.map((p) => xy([p.lat, p.lon]));
  for (let i = 1; i < g.length; i++) {
    const seg = { n: name(e.tags.name), a: g[i - 1], b: g[i] };
    const len = Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]);
    const seen = new Set();
    for (let k = 0; k <= Math.ceil(len / 20); k++) {
      const t = Math.min(1, (k * 20) / (len || 1));
      const [x, y] = [seg.a[0] + (seg.b[0] - seg.a[0]) * t, seg.a[1] + (seg.b[1] - seg.a[1]) * t];
      for (const dx of [-50, 0, 50]) for (const dy of [-50, 0, 50]) seen.add(cell(x + dx, y + dy));
    }
    for (const c of seen) (grid.get(c) ?? grid.set(c, []).get(c)).push(seg);
  }
}
/** Най-близката улица, по която върви отсечката (почти успоредна на нея) */
const street = (p, dir) => {
  let best = null, bd = NEAR;
  for (const { n, a, b } of grid.get(cell(...p)) ?? []) {
    const v = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...v);
    if (!L || Math.abs((v[0] * dir[0] + v[1] * dir[1]) / L) < 0.85) continue;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / L ** 2));
    const d = Math.hypot(p[0] - a[0] - v[0] * t, p[1] - a[1] - v[1] * t);
    if (d < bd) [best, bd] = [n, d];
  }
  return best;
};

const out = { lines: {}, short: {}, at: {} };
const pts = {};
for (const l of lines) {
  const order = new Map();
  const brief = new Set();
  for (const { path } of l.dirs) {
    const here = new Map();
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [xy(path[i - 1]), xy(path[i])];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!len) continue;
      const dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const n = Math.max(1, Math.round(len / 10));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const s = street(p, dir);
        if (!s) continue;
        here.set(s, (here.get(s) ?? 0) + len / n);
        (pts[s] ??= []).push([p[0] / 111320, p[1] / 82000]);
      }
    }
    for (const [s, m] of here) if (m >= MIN) order.set(s, Math.max(order.get(s) ?? 0, m)); else brief.add(s);
  }
  out.lines[l.id] = [...order.keys()];
  out.short[l.id] = [...brief].filter((s) => !order.has(s));
}
// Точка за картата със снимките: мястото от улицата, което е най-близо до средата ѝ
const used = new Set(Object.values(out.lines).flat());
for (const s of [...used].sort((a, b) => a.localeCompare(b, "bg"))) {
  const p = pts[s];
  const c = [0, 1].map((k) => p.reduce((x, q) => x + q[k], 0) / p.length);
  const m = p.reduce((x, q) => (Math.hypot((q[0] - c[0]) * 111, (q[1] - c[1]) * 82) < Math.hypot((x[0] - c[0]) * 111, (x[1] - c[1]) * 82) ? q : x));
  out.at[s] = m.map((x) => +x.toFixed(5));
}
writeFileSync("src/data/line-streets.json", JSON.stringify(out));
console.log(`${Object.keys(out.lines).length} линии, ${used.size} улици, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
