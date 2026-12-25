"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { DataDrivenPropertyValueSpecification, GeoJSONSource, Map as GlMap, StyleSpecification } from "maplibre-gl";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { inkOn } from "@/lib/ink";
import { publicPhotoUrl } from "@/lib/photo-shared";
import { ahead, heading, metres, track, turn, type LatLng } from "@/lib/route-geo";
import { LedSign } from "./LedSign";

type Name = { bg: string; en: string };
type Data = { stops: Record<string, Name & { at: LatLng }>; lines: { id: string; color: string; dirs: { stops: string[]; km: number; path: LatLng[] }[] }[] };
type Place = { at: LatLng; photos: { id: string; fleet: string }[] };
type View = "cab" | "out";
type Net = "now" | "old" | "own";
/** Това, което се движи с всеки кадър – извън React */
type Ride = { s: number; v: number; dir: number; next: number; wait: number };

const FILES: Record<Net, string> = { now: "/lines-map.json", own: "/lines-map.json", old: "/old-lines-map.json" };
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const VMAX = 13; // м/с, около 47 км/ч
const BRAKE = 1.3;
const empty = { type: "FeatureCollection" as const, features: [] };

/** Фасада на панелен блок: три цвята, прозорци и балкони на всеки етаж */
function facade(wall: string, band: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = wall;
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    g.fillStyle = "rgb(0 0 0 / .10)";
    g.fillRect(0, y, 128, 1.5);
    for (let x = 0; x < 128; x += 32) {
      const balcony = (x / 32) % 4 === 1;
      if (balcony) {
        g.fillStyle = "#6d7f8b";
        g.fillRect(x + 2, y + 6, 28, 12);
        g.fillStyle = band;
        g.fillRect(x + 1, y + 17, 30, 11);
      } else {
        g.fillStyle = "#f4f4f1";
        g.fillRect(x + 6, y + 7, 20, 16);
        g.fillStyle = "#7f95a3";
        g.fillRect(x + 8, y + 9, 7, 12);
        g.fillRect(x + 17, y + 9, 7, 12);
      }
    }
  }
  return g.getImageData(0, 0, 128, 128);
}

/** Правоъгълник по посоката на движение: от `back` до `front` метра и `half` настрани */
function slab(p: LatLng, deg: number, back: number, front: number, half: number, base: number, top: number, color: string) {
  const c = [ahead(p, deg, back), ahead(p, deg, front)].flatMap((q) => [ahead(q, deg - 90, half), ahead(q, deg + 90, half)]);
  const ring = [c[0], c[1], c[3], c[2], c[0]].map(([a, b]) => [b, a]);
  return { type: "Feature" as const, properties: { base, top, color }, geometry: { type: "Polygon" as const, coordinates: [ring] } };
}

/** Автобусът: синьо долу, черни прозорци, бял покрив отпред и светеща табела – като Иризарите */
const busShape = (p: LatLng, deg: number) => ({
  type: "FeatureCollection" as const,
  features: [
    slab(p, deg, -6, 6, 1.27, 0.35, 1.05, "#1f86d1"),
    slab(p, deg, -5.98, 5.98, 1.25, 1.05, 2.85, "#1a222a"),
    ...[-4.6, -2.9, 1.1, 2.8].map((x) => slab(p, deg, x - 0.72, x + 0.72, 1.265, 1.35, 2.35, "#5d7788")),
    ...[-1.1, 4.9].map((x) => slab(ahead(p, deg + 90, 0.63), deg, x - 0.6, x + 0.6, 0.65, 0.45, 2.45, "#3e5260")),
    slab(p, deg, -6, 6, 1.27, 2.85, 3.05, "#1f86d1"),
    slab(p, deg, 4.2, 5.9, 0.9, 3.05, 3.12, "#f4f7f9"),
    slab(p, deg, -4.8, 2.6, 0.95, 3.05, 3.35, "#26313a"),
    slab(p, deg, -6.04, -5.9, 1.0, 1.7, 2.6, "#0d1318"),
    slab(p, deg, -6.05, -5.9, 0.55, 2.62, 2.8, "#ffb52e"),
    ...[-1.05, 1.05].map((x) => slab(ahead(p, deg + 90, x), deg, -6.06, -5.9, 0.12, 0.75, 1.25, "#d32f2f")),
    slab(p, deg, 5.9, 6.05, 1.0, 2.45, 2.8, "#ffb52e"),
    ...[-3.1, 2.8].map((x) => slab(p, deg, x - 0.5, x + 0.5, 1.29, 0, 0.98, "#0c0f12")),
  ],
});

type Bits = { trees: LatLng[]; lights: LatLng[]; lamps: LatLng[] };
/** Кръгла форма (осмоъгълник) за корона на дърво или стълб */
function disc([lat, lng]: LatLng, r: number, base: number, top: number, color: string) {
  const ring = Array.from({ length: 9 }, (_, i) => {
    const [a, b] = ahead([lat, lng], i * 45 + 22, r);
    return [b, a];
  });
  return { type: "Feature" as const, properties: { base, top, color }, geometry: { type: "Polygon" as const, coordinates: [ring] } };
}
/** Истинските дървета, светофари и лампи до маршрутите */
const streetBits = ({ trees, lights, lamps }: Bits) => ({
  type: "FeatureCollection" as const,
  features: [
    ...trees.flatMap((p, i) => {
      const h = 6 + ((i * 37) % 30) / 10;
      const g = ["#5f8f4a", "#6b9a50", "#548445"][i % 3];
      return [disc(p, 0.18, 0, h * 0.4, "#6d5844"), disc(p, h * 0.27, h * 0.32, h * 0.5, g), disc(p, h * 0.33, h * 0.5, h * 0.78, g), disc(p, h * 0.2, h * 0.78, h, g)];
    }),
    ...lights.flatMap((p) => [disc(p, 0.08, 0, 2.4, "#59636b"), disc(p, 0.2, 2.4, 2.7, "#2fae5f"), disc(p, 0.2, 2.7, 3, "#e0a526"), disc(p, 0.2, 3, 3.3, "#d33a32")]),
    ...lamps.flatMap((p) => [disc(p, 0.09, 0, 8, "#8b959c"), disc(p, 0.5, 8, 8.15, "#dfe5e8")]),
  ],
});

/** Метри по земята → ширина на линия, вярна при всяко приближение */
const wide = (m: number) => ["interpolate", ["exponential", 2], ["zoom"], 12, m / (57687 / 2 ** 12), 22, m / (57687 / 2 ** 22)] as unknown as DataDrivenPropertyValueSpecification<number>;
/** Ширина на платното в метри по вида на улицата */
const roadWidth = (id: string) => (/motorway(?!_link)|trunk/.test(id) ? 13 : /secondary/.test(id) ? 9.5 : /path/.test(id) ? 2 : /service/.test(id) ? 4 : 6.5);

/** Прави от плоската карта улица: асфалт с истинска ширина, тротоари, трева и бетон */
function asStreet(style: StyleSpecification) {
  style.layers = style.layers.filter((l) => (l.type !== "symbol" || l.id.startsWith("highway-name-m")) && !["building", "building-3d", "natural_earth", "road_area_pattern"].includes(l.id));
  for (const l of style.layers) {
    if (l.type === "background") l.paint = { "background-color": "#ccd3bd" };
    if (l.id === "landuse_residential") l.paint = { "fill-color": "#d3d3ca" } as never;
    if (l.id === "landcover_grass" || l.id === "park") l.paint = { "fill-color": "#a9c78d" } as never;
    if (l.id === "landcover_wood") l.paint = { "fill-color": "#8fb277" } as never;
    if (l.id === "water") l.paint = { "fill-color": "#5fa3cc" } as never;
    if (l.type === "line" && /^(road|bridge|tunnel)_/.test(l.id) && !/rail/.test(l.id)) {
      const casing = l.id.endsWith("casing");
      const w = roadWidth(l.id);
      l.paint = { "line-color": casing ? "#b9b9b3" : /path/.test(l.id) ? "#cfc8b8" : "#6f757a", "line-width": wide(casing ? w + (w > 5 ? 4.5 : 0.6) : w) } as never;
    }
    if (l.type === "symbol") {
      l.paint = { "text-color": "#fff", "text-opacity": 0.75 };
      l.layout = { ...l.layout, "symbol-spacing": 900 };
    }
  }
  return style;
}

export function LineRide({ lang, places }: { lang: string; places: Place[] }) {
  const bg = lang === "bg";
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const speedo = useRef<HTMLSpanElement>(null);
  const ride = useRef<Ride>({ s: 0, v: 0, dir: 0, next: 1, wait: 0 });
  const map = useRef<GlMap | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<"" | "net" | "gl">("");
  const [net, setNet] = useState<Net>("now");
  const [sel, setSel] = useState<{ id: string; dir: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [fast, setFast] = useState(1);
  const [view, setView] = useState<View>("cab");
  /** Следващата спирка и дали автобусът стои на спирка */
  const [now, setNow] = useState<{ next: number; at: number | null }>({ next: 1, at: 0 });

  // Линиите и картата
  useEffect(() => {
    let dead = false;
    let gl: GlMap | undefined;
    const q = new URLSearchParams(window.location.search);
    const asked = q.get("net");
    // измислената линия идва от „Измисли своя линия“ през паметта на раздела
    const own = asked === "own" ? (JSON.parse(sessionStorage.getItem("own-line") ?? "null") as Data["lines"][number] | null) : null;
    const from: Net = own ? "own" : asked === "old" ? "old" : "now";
    (async () => {
      const [lib, file, style, bits] = await Promise.all([
        import("maplibre-gl"),
        fetch(FILES[from]).then((r) => (r.ok ? (r.json() as Promise<Data>) : Promise.reject(new Error("lines")))),
        fetch(STYLE).then((r) => (r.ok ? (r.json() as Promise<StyleSpecification>) : Promise.reject(new Error("style")))),
        fetch("/street-bits.json").then((r) => (r.ok ? (r.json() as Promise<Bits>) : null)).catch(() => null),
      ]);
      if (dead || !box.current) return;
      if (own) file.lines = [own];
      const want = file.lines.find((l) => l.id === q.get("line")) ?? file.lines.find((l) => l.id === "15") ?? file.lines[0];
      setNet(from);
      setData(file);
      setSel({ id: want.id, dir: q.get("dir") === "1" && want.dirs.length > 1 ? 1 : 0 });
      lib.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      try {
        gl = new lib.Map({ container: box.current, style: asStreet(style), center: [27.46, 42.51], zoom: 17, pitch: 60, maxPitch: 85, interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
      } catch {
        return setFailed("gl");
      }
      const m = gl;
      m.on("load", () => {
        if (dead) return;
        m.setSky({ "sky-color": "#7fb6e0", "horizon-color": "#e6f1f8", "fog-color": "#e6f1f8", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.75 });
        m.setLight({ anchor: "map", position: [1.4, 210, 35], intensity: 0.22, color: "#fffaf0" });
        [["#e4dccb", "#b9705a"], ["#dcdfe0", "#6f8fa6"], ["#ead9b4", "#8c9a6a"]].forEach(([a, b], i) => m.addImage(`wall${i}`, facade(a, b), { pixelRatio: 2 }));
        m.addSource("route", { type: "geojson", data: empty });
        m.addSource("poles", { type: "geojson", data: empty });
        m.addSource("bus", { type: "geojson", data: empty });
        m.addSource("street", { type: "geojson", data: bits ? streetBits(bits) : empty });
        m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-opacity": 0.9, "line-width": wide(0.7) } });
        m.addLayer({ id: "woods", type: "fill-extrusion", source: "openmaptiles", "source-layer": "landcover", minzoom: 14, filter: ["==", ["get", "class"], "wood"], paint: { "fill-extrusion-color": "#79a062", "fill-extrusion-height": 6, "fill-extrusion-opacity": 0.9 } });
        m.addLayer({
          id: "houses",
          type: "fill-extrusion",
          source: "openmaptiles",
          "source-layer": "building",
          minzoom: 14,
          filter: ["!=", ["get", "hide_3d"], true],
          paint: {
            "fill-extrusion-pattern": ["concat", "wall", ["to-string", ["%", ["floor", ["*", ["coalesce", ["get", "render_height"], 5], 7]], 3]]],
            "fill-extrusion-height": ["coalesce", ["get", "render_height"], 5],
            "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
            "fill-extrusion-vertical-gradient": true,
          },
        });
        // плосък покрив: иначе прозорците от стените се повтарят и отгоре
        m.addLayer({
          id: "roofs",
          type: "fill-extrusion",
          source: "openmaptiles",
          "source-layer": "building",
          minzoom: 14,
          paint: {
            "fill-extrusion-color": "#b9b4ab",
            "fill-extrusion-base": ["coalesce", ["get", "render_height"], 5],
            "fill-extrusion-height": ["+", ["coalesce", ["get", "render_height"], 5], 0.5],
          },
        });
        for (const id of ["street", "poles", "bus"]) m.addLayer({ id, type: "fill-extrusion", source: id, paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-base": ["get", "base"], "fill-extrusion-height": ["get", "top"] } });
        map.current = m;
        setReady(true);
      });
    })().catch(() => !dead && setFailed("net"));
    return () => {
      dead = true;
      map.current = null;
      gl?.remove();
    };
  }, []);

  const line = data?.lines.find((l) => l.id === sel?.id) ?? null;
  const dir = line && sel ? (line.dirs[sel.dir] ?? line.dirs[0]) : null;
  const road = useMemo(() => {
    if (!dir || !data) return null;
    const t = track(dir.path);
    return { ...t, stopAt: t.place(dir.stops.map((id) => data.stops[id].at)) };
  }, [dir, data]);

  // Нова линия или посока: маршрутът, стълбовете на спирките и автобусът на първата
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !road || !dir || !line || !data || !sel) return;
    const first = road.stopAt[0];
    ride.current = { s: first, v: 0, dir: heading(road.at(first), road.at(first + 12)), next: 1, wait: 0 };
    (m.getSource("route") as GeoJSONSource).setData({ type: "Feature", properties: { color: line.color }, geometry: { type: "LineString", coordinates: road.pts.map(([a, b]) => [b, a]) } });
    (m.getSource("poles") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: road.stopAt.flatMap((s) => {
        const h = heading(road.at(s - 6), road.at(s + 6));
        const p = ahead(road.at(s + 5), h + 90, 5);
        return [slab(p, h, -0.06, 0.06, 0.06, 0, 2.4, "#5b6770"), slab(p, h, -0.05, 0.05, 0.45, 2.4, 3.1, "#0B6FA4"), slab(ahead(p, h, -4), h, -1.8, 1.8, 0.7, 2.3, 2.4, "#3d4a54"), slab(ahead(ahead(p, h, -4), h + 90, 0.65), h, -1.8, 1.8, 0.04, 0.2, 2.3, "#9fb4c1")];
      }),
    });
    const p = new URLSearchParams({ line: sel.id });
    if (sel.dir) p.set("dir", "1");
    if (net !== "now") p.set("net", net);
    window.history.replaceState(window.history.state, "", `?${p}`);
  }, [ready, road, dir, line, data, sel, net]);

  /** Снимките до всяка спирка (до 90 м) */
  const photos = useMemo(() => {
    if (!dir || !data) return [];
    return dir.stops.map((id) => {
      const at = data.stops[id].at;
      const seen = new Map<string, string>();
      for (const p of places) if (metres(p.at, at) < 90) for (const x of p.photos) seen.set(x.id, x.fleet);
      return [...seen].slice(0, 3).map(([pid, fleet]) => ({ id: pid, fleet }));
    });
  }, [dir, data, places]);
  // Движението чете снимките оттук, без да тръгва наново
  const photosAt = useRef(photos);
  useEffect(() => {
    photosAt.current = photos;
  }, [photos]);

  // Движението
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || !road || !line) return;
    let raf = 0;
    let last = 0;
    const paint = () => {
      const r = ride.current;
      const mid = road.at(r.s);
      const pos = ahead(mid, r.dir + 90, 2); // в дясната лента
      const cab = view === "cab";
      const eye = cab ? ahead(pos, r.dir, 4) : ahead(ahead(pos, r.dir, -27), r.dir + 90, 7);
      const aim = cab ? ahead(pos, r.dir, 44) : ahead(pos, r.dir, 12);
      m.jumpTo(m.calculateCameraOptionsFromTo({ lng: eye[1], lat: eye[0] } as never, cab ? 5 : 15, { lng: aim[1], lat: aim[0] } as never, cab ? 1.2 : 1));
      (m.getSource("bus") as GeoJSONSource).setData(cab ? empty : busShape(pos, r.dir));
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, r.s / road.length)})`;
      if (speedo.current) speedo.current.textContent = String(Math.round(r.v * 3.6));
    };
    const step = (t: number) => {
      const dt = Math.min(0.05, last ? (t - last) / 1000 : 0) * fast;
      last = t;
      const r = ride.current;
      const goal = road.stopAt[r.next];
      if (r.wait > 0) {
        r.wait -= dt;
        if (r.wait <= 0) setNow({ next: r.next, at: null });
      } else if (goal === undefined) {
        setPlaying(false);
      } else {
        const left = goal - r.s;
        const bend = Math.abs(turn(heading(road.at(r.s), road.at(r.s + 8)), heading(road.at(r.s + 14), road.at(r.s + 26))));
        const top = Math.min(VMAX, Math.max(4, VMAX - bend * 0.14), Math.sqrt(2 * BRAKE * Math.max(0, left)) + 0.35);
        r.v += Math.max(-3.2 * dt, Math.min(1.25 * dt, top - r.v));
        r.s = Math.min(goal, r.s + r.v * dt);
        if (goal - r.s < 0.3) {
          const at = r.next;
          r.v = 0;
          r.next++;
          r.wait = at === road.stopAt.length - 1 ? 0 : photosAt.current[at]?.length ? 6 : 2.5;
          setNow({ next: r.next, at });
          if (!r.wait) setPlaying(false);
        }
      }
      const want = heading(road.at(r.s - 3), road.at(r.s + 9));
      r.dir = (r.dir + turn(r.dir, want) * Math.min(1, dt * 2.6) + 360) % 360;
      paint();
      raf = requestAnimationFrame(step);
    };
    paint();
    if (playing) raf = requestAnimationFrame(step);
    // при завъртане на телефона картата сменя размера си
    const again = () => !playing && paint();
    m.on("resize", again);
    return () => {
      cancelAnimationFrame(raf);
      m.off("resize", again);
    };
  }, [ready, road, line, playing, fast, view, now.at, now.next]);

  const nameOf = (i: number) => (data && dir && dir.stops[i] ? (bg ? data.stops[dir.stops[i]].bg : data.stops[dir.stops[i]].en) : "");
  const stops = dir?.stops.length ?? 0;
  const done = now.at !== null && now.at === stops - 1;
  const shown = now.at !== null ? now.at : now.next;
  const signText = nameOf(shown);
  const sign = useMemo(() => [{ line: sel?.id ?? "", place: signText, number: "" }], [sel?.id, signText]);

  const choose = (id: string, d: number) => {
    setPlaying(false);
    setNow({ next: 1, at: 0 });
    setSel({ id, dir: d });
  };
  /** Мести автобуса направо на спирка */
  const jump = (i: number) => {
    if (!road || i < 0 || i >= stops) return;
    const s = road.stopAt[i];
    ride.current = { s, v: 0, dir: heading(road.at(s - 3), road.at(s + 9)), next: i + 1, wait: playing && i < stops - 1 ? 3 : 0 };
    setNow({ next: i + 1, at: i });
    if (i === stops - 1) setPlaying(false);
  };
  const start = () => {
    if (done) jump(0);
    else if (!playing && now.at !== null) {
      ride.current.wait = 0;
      setNow({ next: ride.current.next, at: null });
    }
    setPlaying(!playing);
  };
  /** Същото място в Google Maps – отваря се в нов раздел */
  const street = () => {
    if (!road) return;
    const r = ride.current;
    const [lat, lng] = road.at(r.s);
    setPlaying(false);
    window.open(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}&heading=${Math.round(r.dir)}`, "_blank", "noopener");
  };

  const small = "grid min-h-12 place-items-center rounded-xl bg-canvas px-3 text-sm font-semibold hover:bg-line disabled:opacity-40";
  const pics = now.at !== null ? (photos[now.at] ?? []) : [];

  return (
    <div className="mt-5">
      <div role="group" aria-label={bg ? "Избери линия" : "Pick a line"} className="relative -mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-3 [scrollbar-width:thin] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {(data?.lines ?? []).map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={sel?.id === l.id}
            aria-label={`${bg ? "Линия" : "Line"} ${l.id}`}
            onClick={() => choose(l.id, 0)}
            className={`num grid h-11 min-w-12 shrink-0 place-items-center rounded-xl px-3 text-lg font-extrabold ring-1 ring-inset ring-white/20 transition-[opacity,transform] active:scale-[.96] ${sel?.id === l.id ? "" : "opacity-45"}`}
            style={{ background: l.color, color: inkOn(l.color) }}
          >
            {l.id}
          </button>
        ))}
        {!data && <span className="h-11" />}
      </div>

      <div className="relative isolate h-[62dvh] min-h-[400px] w-full overflow-hidden rounded-card bg-[#cfe3f1]">
        <div ref={box} className="size-full" />
        {sel && data && (
          <div className="absolute inset-x-3 top-3 z-10 sm:left-1/2 sm:right-auto sm:w-[34rem] sm:-translate-x-1/2">
            <LedSign items={sign} lang={lang} plain />
          </div>
        )}
        {!ready && !failed && (
          <p role="status" className="absolute inset-0 grid place-items-center font-semibold text-[#0F1B26]">{bg ? "Картата се зарежда…" : "Loading the map…"}</p>
        )}
        {failed && (
          <p role="alert" className="absolute inset-0 grid place-items-center p-6 text-center text-[#0F1B26]">
            {failed === "gl"
              ? bg ? "Този браузър не показва 3D карти. Опитай с по-нов телефон или браузър." : "This browser cannot show 3D maps. Try a newer phone or browser."
              : bg ? "Картата не се зареди. Провери интернета и отвори страницата пак." : "The map did not load. Check your connection and reload the page."}
          </p>
        )}
        {ready && view === "cab" && (
          <svg aria-hidden="true" viewBox="0 0 1000 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-[20%] w-full">
            <path d="M0 70 Q500 10 1000 70 V200 H0Z" fill="#1b2025" />
            <path d="M0 70 Q500 10 1000 70" fill="none" stroke="#3a434b" strokeWidth="6" />
          </svg>
        )}
        {ready && view === "cab" && (
          <svg aria-hidden="true" viewBox="0 0 200 100" className="pointer-events-none absolute bottom-0 left-[6%] h-[24%]">
            <path d="M14 104a86 86 0 0 1 172 0" fill="none" stroke="#07090b" strokeWidth="13" />
            <path d="M14 104a86 86 0 0 1 172 0" fill="none" stroke="#3a434b" strokeWidth="2" />
            <path d="M22 92 74 86M178 92 126 86" stroke="#07090b" strokeWidth="11" />
            <rect x="68" y="70" width="64" height="40" rx="12" fill="#11161a" />
          </svg>
        )}
        {ready && (
          <p className="absolute bottom-1 right-1 z-10 rounded-md bg-black/55 px-1.5 text-[11px] leading-5 text-white">
            © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> · <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>
          </p>
        )}
        {ready && pics.length > 0 && (
          <ul key={now.at} aria-label={bg ? `Снимки от ${nameOf(now.at!)}` : `Photos from ${nameOf(now.at!)}`} className="map-sheet absolute inset-x-3 bottom-[22%] z-10 flex justify-center gap-2">
            {pics.map((p) => (
              <li key={p.id} className="min-w-0 flex-1 sm:max-w-56">
                <Link href={`/${lang}/photo/${p.id}`} className="block overflow-hidden rounded-xl bg-surface shadow-lift">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={publicPhotoUrl(p.id, "thumb")} alt="" className="aspect-video w-full object-cover" />
                  <span className="num block px-2 py-1.5 text-sm font-bold">{p.fleet}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {data && dir && line && (
        <div className="mt-3 rounded-card border border-line bg-surface p-3 shadow-card sm:p-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <span ref={bar} className="block h-full origin-left" style={{ background: line.color, transform: "scaleX(0)" }} />
          </div>
          <div className="mt-3 flex items-start justify-between gap-3">
            <p className="min-w-0" aria-live="polite">
              <span className="block text-sm text-muted">{done ? (bg ? "Последна спирка" : "Last stop") : now.at !== null ? (bg ? "На спирка" : "At stop") : bg ? "Следваща спирка" : "Next stop"} · {Math.min(shown + 1, stops)}/{stops}</span>
              <span className="block truncate font-display text-lg font-bold leading-tight">{nameOf(Math.min(shown, stops - 1))}</span>
            </p>
            <p className="shrink-0 text-right">
              <span ref={speedo} className="num text-2xl font-extrabold tabular-nums">0</span> <span className="text-sm text-muted">{bg ? "км/ч" : "km/h"}</span>
            </p>
          </div>
          <div className="mt-3 grid grid-cols-[3rem_1fr_3rem_4rem] gap-2">
            <button type="button" onClick={() => jump(shown - 1)} disabled={shown < 1} aria-label={bg ? "Предишна спирка" : "Previous stop"} className={small}>⏮</button>
            <button type="button" onClick={start} disabled={!ready} className="min-h-12 rounded-xl bg-sea-500 px-4 font-semibold text-white hover:bg-sea-600 disabled:opacity-50">
              {playing ? (bg ? "Спри" : "Pause") : done ? (bg ? "Отначало" : "Start over") : bg ? "Тръгни" : "Set off"}
            </button>
            <button type="button" onClick={() => jump(now.at !== null ? now.at + 1 : now.next)} disabled={done} aria-label={bg ? "Следваща спирка" : "Next stop"} className={small}>⏭</button>
            <button type="button" onClick={() => setFast(fast === 1 ? 2 : fast === 2 ? 4 : 1)} aria-label={bg ? `Скорост ${fast} пъти` : `Speed ${fast} times`} className={`${small} num`}>{fast}×</button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button type="button" onClick={() => setView(view === "cab" ? "out" : "cab")} className={small}>{view === "cab" ? (bg ? "Гледай отвън" : "Outside view") : bg ? "Гледай от кабината" : "Cab view"}</button>
            {line.dirs.length > 1 && <button type="button" onClick={() => choose(line.id, sel!.dir ? 0 : 1)} className={small}>⇄ {bg ? "Обратно" : "Reverse"}</button>}
            <button type="button" onClick={street} className={`${small} ${line.dirs.length > 1 ? "col-span-2 sm:col-span-1" : ""}`}>{bg ? "Street View тук ↗" : "Street View here ↗"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
