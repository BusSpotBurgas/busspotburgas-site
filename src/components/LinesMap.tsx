"use client";

import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LineTimes } from "@/lib/lines";
import { inkOn } from "@/lib/ink";
import { addTiles } from "@/lib/map-base";

type LatLng = [number, number];
type Stop = { bg: string; en: string; at: LatLng };
type Dir = { to: { bg: string | null; en: string | null }; stops: string[]; min: (number | null)[]; km: number; path: LatLng[]; run?: ([string, string, number] | null)[] };
/** approx: "path" = маршрутът е по описание, без GPS запис; "stops" = само спирките са приблизителни */
type Line = { id: string; color: string; approx?: "path" | "stops"; dirs: Dir[] };
type Data = { made: string; stops: Record<string, Stop>; lines: Line[] };
/** Днешната мрежа и старата (до 25.11.2016) */
type Net = "now" | "old";
type Pass = { line: Line; dir: number; at: number; pole: string; last: boolean };
type Ready = { L: typeof import("leaflet"); map: import("leaflet").Map };

/** Празници с постоянна дата (месец-ден): тогава се кара по неделното разписание. */
const HOLIDAYS = new Set(["1-1", "3-3", "5-1", "5-6", "5-24", "9-6", "9-22", "12-24", "12-25", "12-26"]);
/** До 04:00 още тече предишният ден (нощната линия) */
const DAY_START = 240;

/** Кое разписание важи сега в Бургас и колко минути са минали от началото на деня. */
function sofiaNow() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Sofia", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" })
      .formatToParts(new Date())
      .map((x) => [x.type, Number(x.value)])
  );
  let now = p.hour * 60 + p.minute;
  const day = new Date(Date.UTC(p.year, p.month - 1, p.day));
  if (now < DAY_START) {
    now += 1440;
    day.setUTCDate(day.getUTCDate() - 1);
  }
  const wd = day.getUTCDay();
  const kind = wd === 0 || HOLIDAYS.has(`${day.getUTCMonth() + 1}-${day.getUTCDate()}`) ? 2 : wd === 6 ? 1 : 0;
  return { now, kind };
}

const FILES: Record<Net, string> = { now: "/lines-map.json", old: "/old-lines-map.json" };
const load = (net: Net) => fetch(FILES[net]).then((r) => (r.ok ? (r.json() as Promise<Data>) : Promise.reject(new Error(String(r.status)))));
/** Метри между две близки точки */
const metres = (a: LatLng, b: LatLng) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 82000);

/** Спирката заедно с отсрещната: същото име наблизо */
function around(d: Data, id: string) {
  const s = d.stops[id];
  return [id, ...Object.keys(d.stops).filter((x) => x !== id && d.stops[x].bg === s.bg && metres(d.stops[x].at, s.at) < 250)];
}
/** Всички линии през тези спирки, най-напред през първата; всяка линия и посока – веднъж */
function passing(d: Data, ids: string[]) {
  const out: Pass[] = [];
  for (const pole of ids)
    for (const line of d.lines)
      line.dirs.forEach((x, dir) => {
        const at = x.stops.indexOf(pole);
        if (at < 0) return;
        const had = out.find((o) => o.line === line && o.dir === dir);
        const last = at === x.stops.length - 1;
        if (!had) out.push({ line, dir, at, pole, last });
        else if (had.last && !last) Object.assign(had, { at, pole, last });
      });
  return out;
}
/** Отделните линии от списъка */
const unique = (list: Pass[]) => [...new Map(list.map((x) => [x.line.id, x.line])).values()];

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function Badge({ line }: { line: Line }) {
  return (
    <span className="num inline-grid h-8 min-w-10 shrink-0 place-items-center rounded-lg px-1.5 text-base font-extrabold ring-1 ring-inset ring-white/20" style={{ background: line.color, color: inkOn(line.color) }}>
      {line.id}
    </span>
  );
}

export function LinesMap({ lang, order, times }: { lang: string; order: string[]; times: LineTimes }) {
  const bg = lang === "bg";
  const box = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const keepView = useRef(false);
  const [files, setFiles] = useState<Partial<Record<Net, Data>>>({});
  const [net, setNet] = useState<Net>("now");
  const [query, setQuery] = useState("");
  const [zoomed, setZoomed] = useState(false);
  const data = files[net] ?? null;
  const old = net === "old";
  const [ready, setReady] = useState<Ready | null>(null);
  const [failed, setFailed] = useState(false);
  const [sel, setSel] = useState<{ id: string; dir: number } | null>(null);
  const [stop, setStop] = useState<string | null>(null);
  const [me, setMe] = useState<LatLng | null>(null);
  const [geo, setGeo] = useState<"" | "wait" | "no" | "far">("");
  const [clockNow, setClockNow] = useState<{ now: number; kind: number } | null>(null);

  // Данните и картата
  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    (async () => {
      const [L, file, before] = await Promise.all([import("leaflet").then((m) => m.default), load("now"), load("old")]);
      if (cancelled || !box.current) return;
      const m = (map = L.map(box.current, { scrollWheelZoom: false, zoomControl: false, renderer: L.canvas({ tolerance: 9, padding: 0.3 }) }).setView([42.51, 27.46], 12));
      L.control.zoom({ position: "topright", zoomInTitle: bg ? "Приближи" : "Zoom in", zoomOutTitle: bg ? "Отдалечи" : "Zoom out" }).addTo(m);
      addTiles(L, m);
      m.on("click", () => m.scrollWheelZoom.enable());
      m.on("mouseout", () => m.scrollWheelZoom.disable());
      const rank = new Map(order.map((id, i) => [id, i]));
      file.lines.sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
      const query = new URLSearchParams(window.location.search);
      const want = query.get("line");
      const start: Net = query.get("net") === "old" ? "old" : "now";
      m.on("zoomend", () => setZoomed(m.getZoom() >= 13));
      setFiles({ now: file, old: before });
      setNet(start);
      setReady({ L, map: m });
      setClockNow(sofiaNow());
      if (want && (start === "old" ? before : file).lines.some((l) => l.id === want)) setSel({ id: want, dir: 0 });
    })().catch(() => !cancelled && setFailed(true));
    const tick = setInterval(() => setClockNow(sofiaNow()), 30_000);
    return () => {
      cancelled = true;
      clearInterval(tick);
      map?.remove();
    };
  }, [bg, order]);

  const line = sel && data ? (data.lines.find((l) => l.id === sel.id) ?? null) : null;
  const dir = line ? (line.dirs[sel!.dir] ?? line.dirs[0]) : null;

  /** Показва мястото в частта от картата, която панелът не закрива. */
  const focus = (at: LatLng, zoom: number) => {
    if (!ready) return;
    const { map } = ready;
    const p = map.project(at, zoom);
    const size = map.getSize();
    if (window.innerWidth < 640) p.y += size.y * 0.24;
    else p.x -= 180;
    map.setView(map.unproject(p, zoom), zoom);
  };

  // Маршрутите
  useEffect(() => {
    if (!ready || !data) return;
    const { L, map } = ready;
    const layer = L.layerGroup().addTo(map);
    const pick = (id: string) => (e: import("leaflet").LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(e);
      setStop(null);
      setSel({ id, dir: 0 });
    };
    // Под старите линии бледо стои днешната мрежа, за сравнение
    if (old && files.now) for (const d of files.now.lines.flatMap((l) => l.dirs)) L.polyline(d.path, { color: "#7A8B99", weight: 3, opacity: line ? 0.22 : 0.3, interactive: false }).addTo(layer);
    for (const l of data.lines) {
      if (line && l.id === line.id) continue;
      for (const d of l.dirs) {
        const p = L.polyline(d.path, { color: l.color, weight: line ? 2 : 4, opacity: line ? 0.16 : 0.85, interactive: !line, dashArray: l.approx === "path" ? "10 8" : undefined }).addTo(layer);
        if (!line) p.on("click", pick(l.id));
      }
    }
    const still = keepView.current;
    keepView.current = false;
    if (line && dir) {
      L.polyline(dir.path, { color: "#fff", weight: 10, opacity: 0.95, interactive: false }).addTo(layer);
      L.polyline(dir.path, { color: line.color, weight: 6, interactive: false, dashArray: line.approx === "path" ? "14 10" : undefined }).addTo(layer);
      const wide = window.innerWidth >= 640;
      map.fitBounds(L.latLngBounds(dir.path), { paddingTopLeft: wide ? [400, 60] : [30, 95], paddingBottomRight: wide ? [70, 40] : [30, 270], maxZoom: 15 });
    } else if (!still) map.fitBounds(L.latLngBounds(data.lines.flatMap((l) => l.dirs.flatMap((d) => d.path))), { padding: [16, 16] });
    return () => void layer.remove();
  }, [ready, data, line, dir, old, files.now]);

  // Спирките: на избраната линия винаги; иначе – като се приближи човек
  useEffect(() => {
    if (!ready || !data) return;
    const { L, map } = ready;
    const layer = L.layerGroup().addTo(map);
    const draw = () => {
      layer.clearLayers();
      const zoom = map.getZoom();
      const ids = dir ? [...new Set(dir.stops)] : zoom >= 13 ? Object.keys(data.stops) : stop ? [stop] : [];
      for (const id of ids) {
        const s = data.stops[id];
        const end = !!dir && (id === dir.stops[0] || id === dir.stops[dir.stops.length - 1]);
        const on = id === stop;
        const small = !dir && zoom < 14;
        const name = bg ? s.bg : s.en;
        const c = L.circleMarker(s.at, { radius: on ? 10 : end ? 8 : small ? 4 : 5.5, color: on ? "#E4572E" : (line?.color ?? "#0B6FA4"), weight: on ? 5 : end ? 4 : small ? 2 : 2.5, fillColor: "#fff", fillOpacity: 1 })
          .on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            setStop(id);
            const wide = window.innerWidth >= 640;
            map.panInside(s.at, { paddingTopLeft: wide ? [400, 60] : [40, 90], paddingBottomRight: [60, wide ? 40 : map.getSize().y * 0.58] });
          })
          .addTo(layer);
        if (on || (end && !stop)) c.bindTooltip(name, { permanent: true, direction: "top", offset: [0, -8], className: "stop-tip" });
        else c.bindTooltip(name, { direction: "top", offset: [0, -6], className: "stop-tip" });
      }
      if (me) L.circleMarker(me, { radius: 8, color: "#fff", weight: 3, fillColor: "#2563EB", fillOpacity: 1, interactive: false }).addTo(layer);
    };
    draw();
    map.on("zoomend", draw);
    return () => {
      map.off("zoomend", draw);
      layer.remove();
    };
  }, [ready, data, line, dir, stop, me, bg]);

  // Адресът помни линията, за да може да се прати на приятел
  useEffect(() => {
    if (!data) return;
    const q = [old && "net=old", sel && `line=${encodeURIComponent(sel.id)}`].filter(Boolean).join("&");
    window.history.replaceState(window.history.state, "", q ? `?${q}` : window.location.pathname);
    const strip = chips.current;
    const chip = strip?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (strip && chip) strip.scrollTo({ left: chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2, behavior: "smooth" });
  }, [data, sel, old]);

  /** Избраната спирка: линиите ѝ сега или преди и какво е имало на същото място в другата мрежа */
  const here = useMemo(() => {
    if (!data || !stop) return null;
    const ids = around(data, stop);
    const list = passing(data, ids);
    const other = files[old ? "now" : "old"];
    const near = other
      ? Object.keys(other.stops)
          .map((id) => ({ id, m: Math.min(...ids.map((x) => metres(data.stops[x].at, other.stops[id].at))) }))
          .filter((x) => x.m < 60)
          .sort((a, b) => a.m - b.m)
          .map((x) => x.id)
      : [];
    return { own: list.filter((x) => x.pole === stop), across: list.filter((x) => x.pole !== stop), lines: unique(list), other, near, otherLines: other ? unique(passing(other, near)) : [] };
  }, [data, stop, files, old]);

  /** Намерените по име спирки, по една за всяко място */
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!data || q.length < 2) return [];
    const out: string[] = [];
    for (const [id, s] of Object.entries(data.stops)) {
      if (!s.bg.toLowerCase().includes(q) && !s.en.toLowerCase().includes(q)) continue;
      if (!out.some((x) => data.stops[x].bg === s.bg && metres(data.stops[x].at, s.at) < 250)) out.push(id);
    }
    const starts = (id: string) => {
      const names = [data.stops[id].bg.toLowerCase(), data.stops[id].en.toLowerCase()];
      return names.includes(q) ? 0 : names.some((x) => x.startsWith(q)) ? 1 : 2;
    };
    return out.sort((a, b) => starts(a) - starts(b)).slice(0, 6);
  }, [data, query]);

  const switchNet = (to: Net, at: string | null = null) => {
    if (at) keepView.current = true;
    setSel(null);
    setStop(at);
    setQuery("");
    setNet(to);
  };

  /** Следващите тръгвания от спирка. null = не всички курсове спират там и часът не е сигурен. */
  const next = (l: Line, i: number, at: number, n = 3): number[] | null => {
    const off = l.dirs[i].min[at];
    if (off == null || !clockNow) return null;
    const all = times[l.id] ?? [];
    const t = all.find((x) => x.head === l.dirs[i].to.bg) ?? all[i];
    if (!t) return null;
    return t.days[clockNow.kind]
      .map((m) => (m < DAY_START ? m + 1440 : m) + off)
      .filter((m) => m >= clockNow.now)
      .sort((a, b) => a - b)
      .slice(0, n);
  };
  const say = (list: number[] | null) =>
    list === null ? (bg ? "спира само при някои курсове" : "only some trips stop here") : list.length ? list.map(clock).join(" · ") : bg ? "няма повече за днес" : "no more today";

  const goTo = (id: string) => {
    if (sel) keepView.current = true;
    setSel(null);
    setQuery("");
    setStop(id);
    focus(data!.stops[id].at, 16);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const locate = () => {
    if (!data || !ready || !navigator.geolocation) return setGeo("no");
    setGeo("wait");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const at: LatLng = [coords.latitude, coords.longitude];
        const away = (p: LatLng) => Math.hypot(p[0] - at[0], (p[1] - at[1]) * 0.737);
        const near = Object.entries(data.stops).sort((a, b) => away(a[1].at) - away(b[1].at))[0];
        if (away(near[1].at) > 0.05) return setGeo("far");
        setGeo("");
        setMe(at);
        if (sel) keepView.current = true;
        setSel(null);
        setStop(near[0]);
        focus(near[1].at, 16);
      },
      () => setGeo("no"),
      { timeout: 10_000, maximumAge: 60_000 }
    );
  };

  /** Кога е карала старата линия: „делник 05:00–22:00 · 61 курса, почивен ден …“ */
  const runs = (d: Dir) => {
    const [w, sa, su] = d.run ?? [];
    if (!w && !sa && !su) return bg ? "няма запазено разписание" : "no surviving timetable";
    const one = (x: [string, string, number]) => (x[2] === 1 ? x[0] : `${x[0]}–${x[1]}`) + (bg ? ` (${x[2]} ${x[2] === 1 ? "курс" : "курса"})` : ` (${x[2]})`);
    return [w && `${bg ? "делник" : "weekday"} ${one(w)}`, su ? `${bg ? "неделя" : "Sunday"} ${one(su)}` : bg ? "само в делник" : "weekdays only"].filter(Boolean).join(" · ");
  };
  /** Ред в панела на спирка */
  const row = ({ line: l, dir: i, at, last }: Pass) => {
    const d = l.dirs[i];
    const t = old || last ? null : next(l, i, at);
    return (
      <li key={l.id + i} className="border-t border-line/60 first:border-0">
        <button type="button" onClick={() => { setStop(null); setSel({ id: l.id, dir: i }); }} className="flex min-h-12 w-full items-center gap-3 rounded-lg py-1.5 text-left hover:bg-canvas">
          <Badge line={l} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm">{last ? (bg ? "Последна спирка" : "Last stop") : `→ ${(bg ? d.to.bg : d.to.en) ?? nameOf(d.stops[d.stops.length - 1])}`}</span>
            {old ? <span className="block text-xs tabular-nums text-muted">{runs(d)}</span> : !last && <span className={t?.length ? "num block font-bold" : "block text-sm text-muted"}>{say(t)}</span>}
          </span>
        </button>
      </li>
    );
  };
  const soonest = (list: Pass[]) => (old ? list : list.map((x) => ({ x, t: (x.last ? null : next(x.line, x.dir, x.at, 1))?.[0] ?? 9e4 })).sort((a, b) => a.t - b.t).map(({ x }) => x));
  const nameOf = (id: string) => (bg ? data!.stops[id].bg : data!.stops[id].en);
  const kindName = clockNow && (bg ? ["делник", "събота", "неделя/празник"] : ["weekday", "Saturday", "Sunday & holiday"])[clockNow.kind];
  const chip = "num ring-1 ring-inset ring-white/20 grid h-11 min-w-12 shrink-0 place-items-center rounded-xl px-3 text-lg font-extrabold transition-[opacity,transform] active:scale-[.96]";
  const close = (
    <button type="button" onClick={() => (stop ? setStop(null) : setSel(null))} aria-label={bg ? "Затвори" : "Close"} className="-mr-1 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-canvas">
      ✕
    </button>
  );

  return (
    <div className="mt-5">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div role="group" aria-label={bg ? "Коя мрежа" : "Which network"} className="grid w-full grid-cols-2 rounded-xl bg-line/60 p-1 sm:w-72">
          {(["now", "old"] as const).map((n) => (
            <button key={n} type="button" aria-pressed={net === n} disabled={!files[n]} onClick={() => net !== n && switchNet(n)} className={`min-h-11 rounded-lg px-4 font-semibold ${net === n ? "bg-surface text-ink shadow-card" : "text-muted"}`}>
              {n === "now" ? (bg ? "Сега" : "Today") : bg ? "До 2016 г." : "Until 2016"}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); if (e.key === "Enter" && found[0]) goTo(found[0]); }}
            placeholder={bg ? "Търси спирка, напр. Булаир" : "Find a stop, e.g. Bulair"}
            aria-label={bg ? "Търси спирка" : "Find a stop"}
            enterKeyHint="search"
            autoComplete="off"
            className="min-h-12 w-full rounded-xl border border-line bg-surface px-4 text-base"
          />
          {query.trim().length > 1 && data && (
            <ul className="absolute inset-x-0 top-full z-[1100] mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
              {found.map((id) => (
                <li key={id} className="border-t border-line/60 first:border-0">
                  <button type="button" onClick={() => goTo(id)} className="flex min-h-12 w-full items-center gap-2 px-4 py-2 text-left hover:bg-canvas">
                    <span className="min-w-0 flex-1 truncate">{nameOf(id)}</span>
                    <span className="num shrink-0 text-sm text-muted">{unique(passing(data, around(data, id))).length} {bg ? "линии" : "lines"}</span>
                  </button>
                </li>
              ))}
              {!found.length && <li className="px-4 py-3 text-sm text-muted">{bg ? "Няма такава спирка." : "No such stop."}</li>}
            </ul>
          )}
        </div>
      </div>
      <div ref={chips} className="relative -mx-4 flex gap-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 overflow-x-auto overscroll-x-contain px-4 pb-3 [scrollbar-width:thin]" role="group" aria-label={bg ? "Избери линия" : "Pick a line"}>
        <button type="button" aria-pressed={!sel} onClick={() => { setSel(null); setStop(null); }} className={`${chip} ${sel ? "bg-surface text-ink ring-1 ring-inset ring-line" : "bg-ink text-canvas"}`}>
          {bg ? "Всички" : "All"}
        </button>
        {(data?.lines ?? []).map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={sel?.id === l.id}
            aria-label={`${bg ? "Линия" : "Line"} ${l.id}`}
            onClick={() => { setStop(null); setSel(sel?.id === l.id ? null : { id: l.id, dir: 0 }); }}
            className={`${chip} ${sel && sel.id !== l.id ? "opacity-45" : ""}`}
            style={{ background: l.color, color: inkOn(l.color) }}
          >
            {l.id}
          </button>
        ))}
        {!data && !failed && <span className="h-11" />}
      </div>

      <div className="site-map relative isolate h-[72dvh] min-h-[460px] w-full overflow-hidden rounded-card">
        <div ref={box} className="size-full" />
        {failed && (
          <p role="alert" className="absolute inset-0 grid place-items-center p-6 text-center">
            {bg ? "Картата не се зареди. Провери интернета и отвори страницата пак." : "The map did not load. Check your connection and reload the page."}
          </p>
        )}
        {data && (
          <div className="absolute left-3 top-3 z-[1000] max-w-[70%]">
            <button type="button" onClick={locate} disabled={geo === "wait"} className="min-h-11 rounded-xl bg-surface px-4 text-sm font-semibold shadow-lift disabled:opacity-60">
              📍 {geo === "wait" ? (bg ? "Търся…" : "Locating…") : bg ? "Най-близката спирка" : "Nearest stop"}
            </button>
            {(geo === "no" || geo === "far") && (
              <p role="status" className="mt-2 rounded-xl bg-surface px-3 py-2 text-sm shadow-lift">
                {geo === "far" ? (bg ? "Няма спирка наблизо." : "No stop nearby.") : bg ? "Телефонът не даде местоположение. Разреши го от настройките на браузъра." : "Location is off. Allow it in your browser settings."}
              </p>
            )}
          </div>
        )}

        {data && !sel && !stop && !zoomed && (
          <p className="pointer-events-none absolute inset-x-0 bottom-8 z-[1000] text-center">
            <span className="rounded-full bg-surface px-4 py-2 text-sm font-semibold shadow-lift">{bg ? "Приближи, за да видиш спирките" : "Zoom in to see the stops"}</span>
          </p>
        )}
        {data && stop && here ? (
          <section key={stop} aria-label={nameOf(stop)} className="map-sheet absolute inset-x-2 bottom-6 z-[1001] flex max-h-[58%] flex-col rounded-2xl bg-surface p-3 shadow-lift sm:inset-x-auto sm:left-3 sm:w-[23rem]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0" aria-live="polite">
                <h2 className="font-display text-lg leading-tight">{nameOf(stop)}</h2>
                <p className="text-sm text-muted">{old ? (bg ? "До 25.11.2016 г. · часове от началната спирка" : "Until 25 Nov 2016 · times from the first stop") : <>{bg ? "Следващи по разписание" : "Next by timetable"} · {kindName}</>}</p>
              </div>
              {close}
            </div>
            <div className="mt-2 overflow-y-auto overscroll-contain">
              <ul>{soonest(here.own).map(row)}</ul>
              {here.across.length > 0 && (
                <>
                  <h3 className="mt-2 border-t border-line pt-2 text-sm font-semibold">{new Set(here.across.map((x) => x.pole)).size > 1 ? (bg ? "От другите спирки тук" : "From the other stops here") : bg ? "От отсрещната спирка" : "From the stop across"}</h3>
                  <ul>{soonest(here.across).map(row)}</ul>
                </>
              )}
              {here.otherLines.length > 0 && (
                <button type="button" onClick={() => switchNet(old ? "now" : "old", here.near[0])} className="mt-2 w-full rounded-xl bg-canvas p-3 text-left hover:bg-line">
                  <span className="block text-sm font-semibold">
                    {old ? (bg ? "Днес тук минават" : "Lines here today") : bg ? "До 2016 г. тук минаваха" : "Lines here until 2016"}
                    {here.other!.stops[here.near[0]].bg !== data.stops[stop].bg && <span className="font-normal text-muted"> · „{(bg ? here.other!.stops[here.near[0]].bg : here.other!.stops[here.near[0]].en).replace(/[„“]/g, "")}“</span>}
                  </span>
                  <span className="mt-2 flex flex-wrap gap-1.5">{here.otherLines.map((l) => <Badge key={l.id} line={l} />)}</span>
                </button>
              )}
            </div>
          </section>
        ) : data && line && dir ? (
          <section key={line.id} aria-label={`${bg ? "Линия" : "Line"} ${line.id}`} className="map-sheet absolute inset-x-2 bottom-6 z-[1001] flex max-h-[62%] flex-col rounded-2xl bg-surface p-3 shadow-lift sm:inset-x-auto sm:left-3 sm:w-[23rem]">
            <div className="flex items-start gap-3">
              <Badge line={line} />
              <div className="min-w-0 flex-1" aria-live="polite">
                <h2 className="font-semibold leading-tight">
                  {nameOf(dir.stops[0]) === nameOf(dir.stops[dir.stops.length - 1]) ? `${bg ? "Кръгова линия" : "Circular line"} · ${nameOf(dir.stops[0])}` : `${nameOf(dir.stops[0])} → ${nameOf(dir.stops[dir.stops.length - 1])}`}
                </h2>
                <p className="mt-0.5 text-sm tabular-nums text-muted">
                  {String(dir.km).replace(".", bg ? "," : ".")} {bg ? "км" : "km"} · {dir.stops.length} {bg ? "спирки" : "stops"}
                  {dir.min[dir.min.length - 1] != null && ` · ${dir.min[dir.min.length - 1]} ${bg ? "мин" : "min"}`}
                </p>
              </div>
              {close}
            </div>
            {line.approx === "path" && (
              <p className="mt-2 rounded-lg bg-canvas px-3 py-2 text-xs">{bg ? "Приблизителен маршрут: начертан е по описанието, няма GPS запис." : "Approximate route: drawn from its description, no GPS log exists."}</p>
            )}
            {old ? <p className="mt-2 text-sm tabular-nums">{runs(dir)}</p> : <p className="mt-2 text-sm">
              {bg ? "Тръгва" : "Departs"} <span className="text-muted">({kindName})</span>: <b className="num">{say(next(line, line.dirs.indexOf(dir), 0))}</b>
            </p>}
            <div className="mt-2 flex gap-2">
              {line.dirs.length > 1 && (
                <button type="button" onClick={() => setSel({ id: line.id, dir: line.dirs.indexOf(dir) ? 0 : 1 })} className="min-h-11 flex-1 rounded-xl bg-canvas px-3 text-sm font-semibold hover:bg-line">
                  ⇄ {bg ? "Обратно" : "Reverse"}
                </button>
              )}
              <Link href={`/${lang}/lines/ride?line=${encodeURIComponent(line.id)}${line.dirs.indexOf(dir) ? "&dir=1" : ""}${old ? "&net=old" : ""}`} className="grid min-h-11 flex-1 place-items-center rounded-xl bg-sea-500 px-3 text-sm font-semibold text-white hover:bg-sea-600">
                ▶ {bg ? "Пътувай" : "Ride"}
              </Link>
              <Link href={`/${lang}/lines/${old ? "old/" : ""}${encodeURIComponent(line.id)}`} className="grid min-h-11 flex-1 place-items-center rounded-xl bg-canvas px-3 text-sm font-semibold hover:bg-line">
                {bg ? "Разписание" : "Timetable"}
              </Link>
            </div>
            <details className="mt-2 flex min-h-0 flex-col overflow-y-auto overscroll-contain">
              <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-sea-600">{bg ? "Всички спирки" : "All stops"}</summary>
              <ol className="text-sm">
                {dir.stops.map((id, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => { setStop(id); focus(data.stops[id].at, Math.max(15, ready?.map.getZoom() ?? 15)); }} className="flex min-h-10 w-full items-center gap-3 rounded-lg text-left hover:bg-canvas">
                      <span className="size-3 shrink-0 rounded-full border-[3px] bg-surface" style={{ borderColor: line.color }} />
                      <span className="flex-1">{nameOf(id)}</span>
                      <span className="num pr-2 text-muted">{old ? "" : dir.min[i] == null ? "·" : dir.min[i] ? `+${dir.min[i]}` : ""}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </details>
          </section>
        ) : null}
      </div>
    </div>
  );
}
