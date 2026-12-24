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

/**
 * Поправки там, където OSRM не знае истинския път на автобуса (по описанията на Бургасбус и транспортната схема).
 * BAY: Терминал Юг е на еднопосочна автобусна алея – влиза се от „Иван Вазов“, излиза се на пл. „Царица Йоанна“.
 * TURN: завоят от „Тодор Александров“ по ул. „Спортна“ към центъра – OSRM го смята за забранен.
 * SHAPE: точка по улицата между две спирки, през която автобусът със сигурност минава.
 */
const BAY_IN = [[42.49127, 27.47338], [42.49114, 27.47343], [42.4909, 27.4735], [42.49072, 27.47381]];
const BAY_OUT = [[42.49072, 27.47528], [42.49128, 27.47529], [42.49135, 27.47528]];
const BAY = new Set(["146", "147", "339", "355"]);
const TURN = [[42.48795, 27.44433], [42.49219, 27.44906], [42.49341, 27.45042], [42.49317, 27.45084], [42.49101, 27.45399], [42.49098, 27.45412], [42.49056, 27.45482], [42.49039, 27.455], [42.49055, 27.45557]];
const TURNS = { "142>144": TURN, "252>144": TURN };
const ZADGORSKI = [[42.52234, 27.46351]]; // ул. „Петко Задгорски“, не малката улица успоредно на нея
const SHAPE = { "117>115": ZADGORSKI, "114>116": ZADGORSKI };

/** Пътят по улиците с поправките по-горе; more са още завои (готов път, който минава през втората спирка); ids са номерата на спирките в същия ред като coords. */
export async function busRoad(coords, ids, more = {}) {
  const chunks = [[]]; // { at } = точка за OSRM, { line } = готов път между две извиквания
  const lines = [];
  coords.forEach((at, i) => {
    const bay = BAY.has(String(ids[i]));
    if (i) for (const p of SHAPE[`${ids[i - 1]}>${ids[i]}`] ?? []) chunks.at(-1).push(p);
    const turn = i ? { ...TURNS, ...more }[`${ids[i - 1]}>${ids[i]}`] : null;
    if (turn) {
      chunks.at(-1).push(turn[0]);
      lines.push(turn);
      chunks.push([turn.at(-1)]);
      return;
    }
    if (!bay) return chunks.at(-1).push(at);
    if (i) chunks.at(-1).push(BAY_IN[0]);
    lines.push([...(i ? BAY_IN : []), at, ...(i < coords.length - 1 ? BAY_OUT : [])]);
    chunks.push(i < coords.length - 1 ? [BAY_OUT.at(-1)] : []);
  });
  const raw = [], straight = [];
  for (const [n, c] of chunks.entries()) {
    if (c.length > 1) {
      if (n) await sleep(1100);
      const r = await rawRoad(c);
      raw.push(...r.out);
      straight.push(...r.straight);
    }
    if (lines[n]) raw.push(...lines[n]);
  }
  return finish(raw, coords, straight);
}

/** Пътят по улиците. Ако между две спирки излиза голяма обиколка (автобусна алея, грешна страна), остава права линия. */
export async function road(coords) {
  const { out, straight } = await rawRoad(coords);
  return finish(out, coords, straight);
}

async function rawRoad(coords) {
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
  return { out, straight };
}

function finish(out, coords, straight) {
  const { path, cut } = cutSpurs(out, coords);
  const km = path.reduce((n, p, i) => (i ? n + metres(path[i - 1], p) : 0), 0) / 1000;
  return { path: simplify(path, 4).map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]), km: +km.toFixed(1), straight, cut };
}
