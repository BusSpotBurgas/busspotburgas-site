"use client";

import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LineTimes } from "@/lib/lines";
import { addTiles } from "@/lib/map-base";

type LatLng = [number, number];
type Stop = { bg: string; en: string; at: LatLng };
type Dir = { to: { bg: string | null; en: string | null }; stops: string[]; min: (number | null)[]; km: number; path: LatLng[] };
type Line = { id: string; color: string; dirs: Dir[] };
type Data = { made: string; stops: Record<string, Stop>; lines: Line[] };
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

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Бял или тъмен надпис върху цвета на линията */
const inkOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#0F1B26" : "#fff";
};

function Badge({ line }: { line: Line }) {
  return (
    <span className="num inline-grid h-8 min-w-10 shrink-0 place-items-center rounded-lg px-1.5 text-base font-extrabold" style={{ background: line.color, color: inkOn(line.color) }}>
      {line.id}
    </span>
  );
}

export function LinesMap({ lang, order, times }: { lang: string; order: string[]; times: LineTimes }) {
  const bg = lang === "bg";
  const box = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const keepView = useRef(false);
  const [data, setData] = useState<Data | null>(null);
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
      const [L, file] = await Promise.all([
        import("leaflet").then((m) => m.default),
        fetch("/lines-map.json").then((r) => (r.ok ? (r.json() as Promise<Data>) : Promise.reject(new Error(String(r.status))))),
      ]);
      if (cancelled || !box.current) return;
      const m = (map = L.map(box.current, { scrollWheelZoom: false, zoomControl: false, renderer: L.canvas({ tolerance: 9, padding: 0.3 }) }).setView([42.51, 27.46], 12));
      L.control.zoom({ position: "topright", zoomInTitle: bg ? "Приближи" : "Zoom in", zoomOutTitle: bg ? "Отдалечи" : "Zoom out" }).addTo(m);
      addTiles(L, m);
      m.on("click", () => m.scrollWheelZoom.enable());
      m.on("mouseout", () => m.scrollWheelZoom.disable());
      const rank = new Map(order.map((id, i) => [id, i]));
      file.lines.sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
      const want = new URLSearchParams(window.location.search).get("line");
      setData(file);
      setReady({ L, map: m });
      setClockNow(sofiaNow());
      if (want && file.lines.some((l) => l.id === want)) setSel({ id: want, dir: 0 });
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
    for (const l of data.lines) {
      if (line && l.id === line.id) continue;
      for (const d of l.dirs) {
        const p = L.polyline(d.path, { color: l.color, weight: line ? 2 : 4, opacity: line ? 0.16 : 0.85, interactive: !line }).addTo(layer);
        if (!line) p.on("click", pick(l.id));
      }
    }
    const still = keepView.current;
    keepView.current = false;
    if (line && dir) {
      L.polyline(dir.path, { color: "#fff", weight: 10, opacity: 0.95, interactive: false }).addTo(layer);
      L.polyline(dir.path, { color: line.color, weight: 6, interactive: false }).addTo(layer);
      const wide = window.innerWidth >= 640;
      map.fitBounds(L.latLngBounds(dir.path), { paddingTopLeft: wide ? [400, 60] : [30, 95], paddingBottomRight: wide ? [70, 40] : [30, 270], maxZoom: 15 });
    } else if (!still) map.fitBounds(L.latLngBounds(data.lines.flatMap((l) => l.dirs.flatMap((d) => d.path))), { padding: [16, 16] });
    return () => void layer.remove();
  }, [ready, data, line, dir]);

  // Спирките: на избраната линия винаги; иначе – като се приближи човек
  useEffect(() => {
    if (!ready || !data) return;
    const { L, map } = ready;
    const layer = L.layerGroup().addTo(map);
    const draw = () => {
      layer.clearLayers();
      const zoom = map.getZoom();
      const ids = dir ? [...new Set(dir.stops)] : zoom >= 14 ? Object.keys(data.stops) : stop ? [stop] : [];
      for (const id of ids) {
        const s = data.stops[id];
        const end = !!dir && (id === dir.stops[0] || id === dir.stops[dir.stops.length - 1]);
        const on = id === stop;
        const name = bg ? s.bg : s.en;
        const c = L.circleMarker(s.at, { radius: on ? 10 : end ? 8 : 5.5, color: on ? "#E4572E" : (line?.color ?? "#0B6FA4"), weight: on ? 5 : end ? 4 : 2.5, fillColor: "#fff", fillOpacity: 1 })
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
    window.history.replaceState(window.history.state, "", sel ? `?line=${encodeURIComponent(sel.id)}` : window.location.pathname);
    const strip = chips.current;
    const chip = strip?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (strip && chip) strip.scrollTo({ left: chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2, behavior: "smooth" });
  }, [data, sel]);

  /** Кои линии минават през всяка спирка: [линия, посока, номер на спирката] */
  const through = useMemo(() => {
    const m = new Map<string, { line: Line; dir: number; at: number }[]>();
    for (const l of data?.lines ?? [])
      l.dirs.forEach((d, i) =>
        d.stops.forEach((s, at) => {
          // Последната спирка е слизане; кръговите тръгват пак от първата
          if (at === d.stops.length - 1) return;
          const list = m.get(s) ?? [];
          if (!list.some((x) => x.line === l && x.dir === i)) list.push({ line: l, dir: i, at });
          m.set(s, list);
        })
      );
    return m;
  }, [data]);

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

  const nameOf = (id: string) => (bg ? data!.stops[id].bg : data!.stops[id].en);
  const kindName = clockNow && (bg ? ["делник", "събота", "неделя/празник"] : ["weekday", "Saturday", "Sunday & holiday"])[clockNow.kind];
  const chip = "num grid h-11 min-w-12 shrink-0 place-items-center rounded-xl px-3 text-lg font-extrabold transition-[opacity,transform] active:scale-[.96]";
  const close = (
    <button type="button" onClick={() => (stop ? setStop(null) : setSel(null))} aria-label={bg ? "Затвори" : "Close"} className="-mr-1 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-canvas">
      ✕
    </button>
  );

  return (
    <div className="mt-5">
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

        {data && stop ? (
          <section key={stop} aria-label={nameOf(stop)} className="map-sheet absolute inset-x-2 bottom-6 z-[1001] flex max-h-[52%] flex-col rounded-2xl bg-surface p-3 shadow-lift sm:inset-x-auto sm:left-3 sm:w-[23rem]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0" aria-live="polite">
                <h2 className="font-display text-lg leading-tight">{nameOf(stop)}</h2>
                <p className="text-sm text-muted">{bg ? "Следващи по разписание" : "Next by timetable"} · {kindName}</p>
              </div>
              {close}
            </div>
            <ul className="mt-1 overflow-y-auto overscroll-contain">
              {(through.get(stop) ?? [])
                .map((x) => ({ ...x, at: next(x.line, x.dir, x.at) }))
                .sort((a, b) => (a.at?.[0] ?? 9e4) - (b.at?.[0] ?? 9e4))
                .map(({ line: l, dir: i, at }) => (
                <li key={l.id + i} className="border-t border-line/60 first:border-0">
                  <button type="button" onClick={() => { setStop(null); setSel({ id: l.id, dir: i }); }} className="flex min-h-12 w-full items-center gap-3 rounded-lg py-1.5 text-left hover:bg-canvas">
                    <Badge line={l} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">→ {(bg ? l.dirs[i].to.bg : l.dirs[i].to.en) ?? nameOf(l.dirs[i].stops[l.dirs[i].stops.length - 1])}</span>
                      <span className={at?.length ? "num block font-bold" : "block text-sm text-muted"}>{say(at)}</span>
                    </span>
                  </button>
                </li>
              ))}
              {!through.get(stop) && <li className="py-2 text-sm text-muted">{bg ? "Последна спирка: оттук не тръгва линия." : "Last stop: no departures from here."}</li>}
            </ul>
          </section>
        ) : data && line && dir ? (
          <section key={line.id} aria-label={`${bg ? "Линия" : "Line"} ${line.id}`} className="map-sheet absolute inset-x-2 bottom-6 z-[1001] flex max-h-[62%] flex-col rounded-2xl bg-surface p-3 shadow-lift sm:inset-x-auto sm:left-3 sm:w-[23rem]">
            <div className="flex items-start gap-3">
              <Badge line={line} />
              <div className="min-w-0 flex-1" aria-live="polite">
                <h2 className="font-semibold leading-tight">
                  {nameOf(dir.stops[0])} → {nameOf(dir.stops[dir.stops.length - 1])}
                </h2>
                <p className="mt-0.5 text-sm tabular-nums text-muted">
                  {String(dir.km).replace(".", bg ? "," : ".")} {bg ? "км" : "km"} · {dir.stops.length} {bg ? "спирки" : "stops"}
                  {dir.min[dir.min.length - 1] != null && ` · ${dir.min[dir.min.length - 1]} ${bg ? "мин" : "min"}`}
                </p>
              </div>
              {close}
            </div>
            <p className="mt-2 text-sm">
              {bg ? "Тръгва" : "Departs"} <span className="text-muted">({kindName})</span>: <b className="num">{say(next(line, line.dirs.indexOf(dir), 0))}</b>
            </p>
            <div className="mt-2 flex gap-2">
              {line.dirs.length > 1 && (
                <button type="button" onClick={() => setSel({ id: line.id, dir: line.dirs.indexOf(dir) ? 0 : 1 })} className="min-h-11 flex-1 rounded-xl bg-canvas px-3 text-sm font-semibold hover:bg-line">
                  ⇄ {bg ? "Обратно" : "Reverse"}
                </button>
              )}
              <Link href={`/${lang}/lines/${encodeURIComponent(line.id)}`} className="grid min-h-11 flex-1 place-items-center rounded-xl bg-canvas px-3 text-sm font-semibold hover:bg-line">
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
                      <span className="num pr-2 text-muted">{dir.min[i] == null ? "·" : dir.min[i] ? `+${dir.min[i]}` : ""}</span>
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
