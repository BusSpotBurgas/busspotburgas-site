import { metres, track, type LatLng } from "./route-geo";

export type NetData = { stops: Record<string, { bg: string; en: string; at: LatLng }>; lines: { id: string; color: string; dirs: { stops: string[]; min: number[]; km: number; path: LatLng[] }[] }[] };
type Edge = { to: string; m: number; min: number; path: LatLng[]; back: boolean };
export type Graph = Map<string, Edge[]>;

/** Мрежата: между две съседни спирки – пътят, по който автобусите наистина минават */
export function buildGraph(d: NetData): Graph {
  const best = new Map<string, Edge & { from: string }>();
  const add = (from: string, e: Edge) => {
    const k = `${from}>${e.to}`;
    const old = best.get(k);
    if (!old || (old.back && !e.back) || (old.back === e.back && e.m < old.m)) best.set(k, { ...e, from });
  };
  for (const l of d.lines) {
    for (const dir of l.dirs) {
      const t = track(dir.path);
      const at = t.place(dir.stops.map((s) => d.stops[s].at));
      // точките на пътя с разстоянието им от началото
      const run: number[] = [0];
      for (let i = 1; i < t.pts.length; i++) run.push(run[i - 1] + metres(t.pts[i - 1], t.pts[i]));
      for (let i = 1; i < dir.stops.length; i++) {
        const [a, b] = [at[i - 1], at[i]];
        if (dir.stops[i - 1] === dir.stops[i]) continue;
        const path = [t.at(a), ...t.pts.filter((_, k) => run[k] > a && run[k] < b), t.at(b)];
        const e = { m: Math.max(1, b - a), min: Math.max(0.5, dir.min[i] - dir.min[i - 1]), path };
        add(dir.stops[i - 1], { ...e, to: dir.stops[i], back: false });
        // наобратно по същата улица – само ако няма истински път
        add(dir.stops[i], { ...e, to: dir.stops[i - 1], path: path.toReversed(), back: true });
      }
    }
  }
  const g: Graph = new Map();
  for (const { from, ...e } of best.values()) g.set(from, [...(g.get(from) ?? []), e]);
  return g;
}

/** Най-късият път между две спирки по мрежата */
function between(g: Graph, from: string, to: string) {
  const cost = new Map([[from, 0]]);
  const prev = new Map<string, { from: string; e: Edge }>();
  const open = new Set([from]);
  while (open.size) {
    let cur = "";
    for (const id of open) if (!cur || cost.get(id)! < cost.get(cur)!) cur = id;
    if (cur === to) break;
    open.delete(cur);
    for (const e of g.get(cur) ?? []) {
      const c = cost.get(cur)! + e.m * (e.back ? 2.5 : 1);
      if (c < (cost.get(e.to) ?? Infinity)) {
        cost.set(e.to, c);
        prev.set(e.to, { from: cur, e });
        open.add(e.to);
      }
    }
  }
  if (!prev.has(to)) return null;
  const list: Edge[] = [];
  for (let at = to; at !== from; at = prev.get(at)!.from) list.unshift(prev.get(at)!.e);
  return list;
}

/** Маршрутът през избраните спирки: чертеж, метри и минути. straight = парче без улица */
export function planRoute(d: NetData, g: Graph, stops: string[]) {
  const path: LatLng[] = [];
  let m = 0;
  let min = 0;
  let straight = false;
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [d.stops[stops[i - 1]].at, d.stops[stops[i]].at];
    const way = between(g, stops[i - 1], stops[i]);
    if (way) for (const e of way) {
      path.push(...e.path);
      m += e.m;
      min += e.min;
    } else {
      const len = metres(a, b);
      path.push(a, b);
      m += len;
      min += len / 350;
      straight = true;
    }
  }
  return { path, km: m / 1000, minutes: Math.round(min), straight };
}
