export type LatLng = [number, number];

/** Метри между две близки точки (около Бургас) */
export const metres = (a: LatLng, b: LatLng) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 82000);
/** Посока от a към b в градуси: 0 = север, 90 = изток */
export const heading = (a: LatLng, b: LatLng) => ((Math.atan2((b[1] - a[1]) * 82000, (b[0] - a[0]) * 111320) * 180) / Math.PI + 360) % 360;
/** Разлика между две посоки, −180…180 */
export const turn = (from: number, to: number) => ((to - from + 540) % 360) - 180;
/** Точка на `m` метра от `p` в посока `deg` */
export const ahead = (p: LatLng, deg: number, m: number): LatLng => [p[0] + (Math.cos((deg * Math.PI) / 180) * m) / 111320, p[1] + (Math.sin((deg * Math.PI) / 180) * m) / 82000];

/** Път с измерени разстояния: точка на s метра от началото и къде по него стоят спирките. */
export function track(path: LatLng[]) {
  const pts = path.filter((p, i) => !i || metres(p, path[i - 1]) > 0.5);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + metres(pts[i - 1], pts[i]));
  const length = cum[cum.length - 1];
  const at = (s: number): LatLng => {
    const x = Math.max(0, Math.min(length, s));
    let lo = 0;
    let hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= x) lo = mid;
      else hi = mid;
    }
    const k = (x - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * k, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * k];
  };
  /** Спирките подред по пътя: всяка е след предишната, най-близо до мястото си */
  const place = (stops: LatLng[]) => {
    const n = Math.ceil(length / 10);
    const grid = Array.from({ length: n + 1 }, (_, i) => at((i / n) * length));
    // cost[k] = най-малкият сбор от разстояния, ако тази спирка е в точка k
    let cost = grid.map((g) => metres(g, stops[0]));
    const from: number[][] = [];
    for (let i = 1; i < stops.length; i++) {
      const prev: number[] = [];
      const next: number[] = [];
      let best = Infinity;
      let who = 0;
      for (let k = 0; k <= n; k++) {
        if (cost[k] < best) [best, who] = [cost[k], k];
        prev.push(who);
        next.push(best + metres(grid[k], stops[i]));
      }
      from.push(prev);
      cost = next;
    }
    let k = cost.indexOf(Math.min(...cost));
    const out = [k];
    for (let i = from.length - 1; i >= 0; i--) out.unshift((k = from[i][k]));
    return out.map((x) => (x / n) * length);
  };
  return { pts, length, at, place };
}
