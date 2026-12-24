// Общите сметки за картите на линиите (днешни и стари): път по улиците и опростяване.
const OSRM = "https://router.project-osrm.org/route/v1/driving";
const UA = { "User-Agent": "busspot-timetable-import" };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const getJson = async (url) => {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: UA }).catch(() => null);
    if (r?.ok) return r.json();
    if (i === 3) throw new Error(`${url.slice(0, 90)}: ${r?.status ?? "няма връзка"}`);
    await sleep(1500 * (i + 1));
  }
};

export const metres = ([a, b], [c, d]) => Math.hypot((c - a) * 111320, (d - b) * 111320 * Math.cos((a * Math.PI) / 180));

/** Маха излишните точки (Douglas–Peucker), отклонение до `tol` метра. */
export function simplify(pts, tol) {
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
export async function road(coords) {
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
