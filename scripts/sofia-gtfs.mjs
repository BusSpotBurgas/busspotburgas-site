// Линиите, спирките и курсовете на София за следващите 7 дни (отворени данни на ЦГМ, CC BY 4.0).
//   node scripts/sofia-gtfs.mjs                 → public/sofia/razpisanie.json (резервното копие в сайта)
//   node scripts/sofia-gtfs.mjs --upload        → Supabase Storage, sofia/razpisanie.json.gz (всяка нощ от GitHub)
//   --zip=файл  вече свален архив,  --day=ГГГГММДД  първи ден,  --out=файл  друго място
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, inflateRawSync } from "node:zlib";

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const URL_STATIC = "https://gtfs.sofiatraffic.bg/api/v1/static";

let zip;
if (arg("zip")) zip = readFileSync(arg("zip"));
else {
  const r = await fetch(URL_STATIC, { signal: AbortSignal.timeout(180_000) });
  if (!r.ok) throw new Error(`Данните не се свалиха: ${r.status}`);
  zip = Buffer.from(await r.arrayBuffer());
}

// Четене на архива (само това, което ни трябва от формата zip)
const files = new Map();
{
  let e = zip.length - 22;
  while (e >= 0 && zip.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Сваленото не е zip архив");
  let p = zip.readUInt32LE(e + 16);
  for (let i = zip.readUInt16LE(e + 10); i > 0; i--) {
    const n = zip.readUInt16LE(p + 28);
    files.set(zip.toString("utf8", p + 46, p + 46 + n), {
      method: zip.readUInt16LE(p + 10),
      size: zip.readUInt32LE(p + 20),
      at: zip.readUInt32LE(p + 42),
    });
    p += 46 + n + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
}
const text = (name) => {
  const f = files.get(name);
  if (!f) throw new Error(`Липсва ${name}`);
  const s = f.at + 30 + zip.readUInt16LE(f.at + 26) + zip.readUInt16LE(f.at + 28);
  const b = zip.subarray(s, s + f.size);
  return (f.method ? inflateRawSync(b) : b).toString("utf8").replace(/^\uFEFF/, "");
};
const cells = (l) => l.match(/("[^"]*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, ""));
/** Редовете като масив от исканите колони – по име, за да не пречи смяна на реда им. */
const rows = (name, cols) => {
  const L = text(name).split(/\r?\n/);
  const head = cells(L[0]);
  const ix = cols.map((c) => head.indexOf(c));
  if (ix.includes(-1)) throw new Error(`${name}: няма колона ${cols[ix.indexOf(-1)]}`);
  return L.slice(1).filter(Boolean).map((l) => {
    const c = l.includes('"') ? cells(l) : l.split(",");
    return ix.map((i) => c[i] ?? "");
  });
};

// Опростяване на линиите (Дъглас–Пойкер, в метри) и кодиране
const KX = Math.cos((42.69 * Math.PI) / 180) * 111320;
const KY = 110574;
const simplify = (P, e) => {
  if (P.length < 3) return P;
  const X = P.map((p) => [p[1] * KX, p[0] * KY]);
  const keep = new Uint8Array(P.length);
  keep[0] = keep[P.length - 1] = 1;
  const st = [[0, P.length - 1]];
  while (st.length) {
    const [a, b] = st.pop();
    let m = 0, j = -1;
    const [ax, ay] = X[a];
    const dx = X[b][0] - ax, dy = X[b][1] - ay, q = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const px = X[i][0] - ax, py = X[i][1] - ay;
      const t = q ? Math.max(0, Math.min(1, (px * dx + py * dy) / q)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > m) { m = d; j = i; }
    }
    if (m > e) { keep[j] = 1; st.push([a, j], [j, b]); }
  }
  return P.filter((_, i) => keep[i]);
};
const encode = (P) => {
  let o = "", a = 0, b = 0;
  const f = (v) => {
    v = v < 0 ? ~(v << 1) : v << 1;
    while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; }
    o += String.fromCharCode(v + 63);
  };
  for (const p of P) {
    const x = Math.round(p[0] * 1e5), y = Math.round(p[1] * 1e5);
    f(x - a); f(y - b); a = x; b = y;
  }
  return o;
};
const small = new Set("ул. бул. кв. ж.к. жк пл. с. гр. на и до от за в с по ст.".split(" "));
const caps = /^(умбал|нсбал|мбал|сбал|нпз|спз|тец|нди|бан|унсс|вма|сат|тц|жп|дкц|мвр|нато|цум|убо|дзи|хтму|ау|ндк|уасг|су|дту|лту|ту|цска|вмро|двгд|нвмс|мол|рум|убг|ссуб)$/;
const nice = (s) => {
  s = s.replace(/\s+/g, " ").trim().toLowerCase().split(" ")
    .map((w) => (small.has(w) ? w : caps.test(w) ? w.toUpperCase() : w.replace(/(^|[-"„(.])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())))
    .join(" ");
  return s ? s[0].toUpperCase() + s.slice(1) : s;
};

const d0 = arg("day") ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" }).format(new Date()).replaceAll("-", "");
const days = [...Array(7)].map((_, i) =>
  new Date(Date.UTC(+d0.slice(0, 4), +d0.slice(4, 6) - 1, +d0.slice(6) + i)).toISOString().slice(0, 10).replaceAll("-", "")
);
const on = new Map(days.map((d) => [d, new Set()]));
for (const [s, d, x] of rows("calendar_dates.txt", ["service_id", "date", "exception_type"])) if (x === "1") on.get(d)?.add(s);

// Всички курсове: за формата на линиите трябват и тези извън седмицата
const trips = new Map();
const count = new Map(); // линия|форма → { n, посока, представителен курс }
for (const [r, s, id, h, b, sh] of rows("trips.txt", ["route_id", "service_id", "trip_id", "trip_headsign", "block_id", "shape_id"])) {
  let m = 0;
  days.forEach((d, i) => { if (on.get(d).has(s)) m |= 1 << i; });
  const key = `${r}|${sh}`;
  let c = count.get(key);
  if (!c) count.set(key, (c = { n: 0, h, trip: id }));
  c.n++;
  if (m || c.trip === id) trips.set(id, { m, key, b, q: [] });
}
for (const [id, dep, stop, seq] of rows("stop_times.txt", ["trip_id", "departure_time", "stop_id", "stop_sequence"])) {
  const t = trips.get(id);
  if (!t) continue;
  const [h, m, s] = dep.split(":");
  t.q.push([+seq, +h * 3600 + m * 60 + +s, stop]);
}
for (const t of trips.values()) t.q.sort((a, b) => a[0] - b[0]);

const shapes = new Map();
for (const [id, la, lo, n] of rows("shapes.txt", ["shape_id", "shape_pt_lat", "shape_pt_lon", "shape_pt_sequence"])) {
  if (!shapes.has(id)) shapes.set(id, []);
  shapes.get(id).push([+n, +la, +lo]);
}
const TYPE = { 0: "tram", 3: "bus", 11: "trolley", 1: "metro" };
const map = [], main = new Map(), used = new Set();
for (const [id, no, name, type, color] of rows("routes.txt", ["route_id", "route_short_name", "route_long_name", "route_type", "route_color"])) {
  const ks = [...count.keys()].filter((k) => k.startsWith(`${id}|`)).sort((a, b) => count.get(b).n - count.get(a).n);
  if (!ks.length) continue;
  map.push(["line", id, no, /^N/i.test(no) ? "night" : TYPE[type] ?? "bus", nice(name).replaceAll(" - ", " – "), color]);
  for (const k of ks) {
    const s = k.split("|")[1], c = count.get(k);
    const p = (shapes.get(s) ?? []).sort((a, b) => a[0] - b[0]).map((x) => [x[1], x[2]]);
    if (p.length < 2) continue;
    const st = trips.get(c.trip).q.map((x) => x[2]);
    st.forEach((x) => used.add(x));
    main.set(k, st.join(" "));
    map.push(["shape", s, id, c.n, nice(c.h), encode(simplify(p, 2.5)), st.join(" ")]);
  }
}

// Курсовете: общ модел на времената + начален час
const pat = new Map(), blocks = new Map(), courses = [], out = [["days", ...days]];
for (const [id, t] of trips) {
  if (!t.m || !t.q.length) continue;
  const st = t.q.map((x) => x[2]).join(" ");
  if (st !== main.get(t.key)) t.q.forEach((x) => used.add(x[2]));
  const off = t.q.slice(1).map((x, i) => x[1] - t.q[i][1]);
  const row = [t.key, off.every((x) => x % 60 === 0) ? off.map((x) => x / 60).join(",") : "s" + off.join(","), st === main.get(t.key) ? 0 : st];
  const k = JSON.stringify(row);
  if (!pat.has(k)) { pat.set(k, pat.size); out.push(["p", ...row]); }
  if (!blocks.has(t.b)) blocks.set(t.b, blocks.size);
  courses.push([id, pat.get(k), t.q[0][1], blocks.get(t.b), t.m]);
}
out.push(...courses);
const stops = new Map(rows("stops.txt", ["stop_id", "stop_code", "stop_name", "stop_lat", "stop_lon"]).map((s) => [s[0], s]));
for (const id of used) {
  const s = stops.get(id);
  if (s) map.push(["stop", id, nice(s[2]), +(+s[3]).toFixed(5), +(+s[4]).toFixed(5), s[1]]);
}

const n = { дни: `${days[0]}–${days[6]}`, линии: map.filter((x) => x[0] === "line").length, спирки: used.size, курсове: courses.length };
console.log(n);
// Празни или орязани данни не бива да заменят добрите
if (n.линии < 60 || n.спирки < 1000 || days.slice(0, 2).some((_, i) => courses.filter((c) => c[4] & (1 << i)).length < 1500))
  throw new Error("Данните изглеждат непълни – не ги записвам");

const list = (L) => "[\n" + L.map((x) => JSON.stringify(x)).join(",\n") + "\n]";
const body = `{"made":"${new Date().toISOString()}","map":${list(map)},"trips":${list(out)}}`;
if (process.argv.includes("--upload")) {
  const { createClient } = await import("@supabase/supabase-js");
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
  if (!url || !key) throw new Error("Липсват NEXT_PUBLIC_SUPABASE_URL и SUPABASE_SECRET_KEY");
  const { storage } = createClient(url, key, { auth: { persistSession: false } });
  const { error: none } = await storage.getBucket("sofia");
  if (none) {
    const { error } = await storage.createBucket("sofia", { public: true, fileSizeLimit: "5MB" });
    if (error) throw error;
  }
  const gz = gzipSync(body, { level: 9 });
  const { error } = await storage.from("sofia").upload("razpisanie.json.gz", gz, { contentType: "application/gzip", cacheControl: "3600", upsert: true });
  if (error) throw error;
  console.log("Качено", gz.length >> 10, "KB");
} else {
  const file = arg("out") ?? "public/sofia/razpisanie.json";
  writeFileSync(file, body + "\n");
  console.log(file, body.length >> 10, "KB, свито", gzipSync(body).length >> 10, "KB");
}
