"use client";

import "leaflet/dist/leaflet.css";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { inkOn } from "@/lib/ink";
import { addTiles } from "@/lib/map-base";
import { deleteOwnLineAction, saveOwnLineAction, voteOwnLineAction, type OwnLine } from "@/lib/own-lines-actions";
import { buildGraph, planRoute, type NetData } from "@/lib/own-route";
import { PAPER_MODELS } from "@/lib/paper-models";
import { LedSign } from "./LedSign";
import { BusStage } from "./PaperBus";
import { Defs, type Look } from "./PaperParts";

type Leaflet = typeof import("leaflet");
type Draft = { number: string; note: string; color: string; model: string; headway: number; stops: string[] };

const COLORS = ["#E4572E", "#C2185B", "#7B3FA0", "#1D4ED8", "#0B6FA4", "#00897B", "#2E7D32", "#8A6D00", "#6D4C41", "#0F1B26"];
const EMPTY: Draft = { number: "", note: "", color: COLORS[0], model: "i18", headway: 15, stops: [] };
const KEEP = "own-line-draft";
const nf = (n: number, bg: boolean) => n.toFixed(1).replace(".", bg ? "," : ".");
const model = (id: string) => PAPER_MODELS.find((m) => m.id === id) ?? PAPER_MODELS[0];
/** Колко коли трябват: отиване, връщане и по 5 минути почивка на двата края */
const fleetFor = (minutes: number, headway: number) => Math.max(1, Math.ceil((minutes * 2 + 10) / headway));

export function OwnLines({ lang, saved, admin }: { lang: string; saved: OwnLine[] | null; admin: boolean }) {
  const bg = lang === "bg";
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const lib = useRef<{ L: Leaflet; map: LeafletMap; layer: LayerGroup } | null>(null);
  const [ready, setReady] = useState(false);
  const [net, setNet] = useState<NetData | null>(null);
  const [failed, setFailed] = useState(false);
  const [d, setD] = useState<Draft>(EMPTY);
  const [query, setQuery] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const [votes, setVotes] = useState<Record<number, boolean | null>>({});

  useEffect(() => {
    let dead = false;
    let map: LeafletMap | undefined;
    (async () => {
      const [L, data] = await Promise.all([import("leaflet"), fetch("/lines-map.json").then((r) => (r.ok ? (r.json() as Promise<NetData>) : Promise.reject(new Error("lines"))))]);
      if (dead || !box.current) return;
      map = L.map(box.current, { scrollWheelZoom: false, renderer: L.canvas({ tolerance: 9, padding: 0.3 }) }).setView([42.51, 27.46], 13);
      map.attributionControl.setPrefix(false);
      addTiles(L, map);
      lib.current = { L, map, layer: L.layerGroup().addTo(map) };
      setNet(data);
      setReady(true);
      // недовършената линия се помни на устройството
      try {
        const old = JSON.parse(localStorage.getItem(KEEP) ?? "null") as Draft | null;
        if (old && Array.isArray(old.stops)) {
          const stops = old.stops.filter((s) => data.stops[s]);
          setD({ ...EMPTY, ...old, stops });
          if (stops.length > 1) map.fitBounds(stops.map((s) => data.stops[s].at), { padding: [30, 30], animate: false });
        }
      } catch {}
    })().catch(() => !dead && setFailed(true));
    return () => {
      dead = true;
      lib.current = null;
      map?.remove();
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEEP, JSON.stringify(d));
    } catch {}
  }, [d, ready]);

  const graph = useMemo(() => (net ? buildGraph(net) : null), [net]);
  const route = useMemo(() => (net && graph ? planRoute(net, graph, d.stops) : null), [net, graph, d.stops]);
  const nameOf = (id: string) => (net?.stops[id] ? (bg ? net.stops[id].bg : net.stops[id].en) : "");

  const set = (x: Partial<Draft>) => {
    setMsg(null);
    setD((old) => ({ ...old, ...x }));
  };
  const toggle = (id: string) => {
    setMsg(null);
    setD((old) => ({ ...old, stops: old.stops.includes(id) ? old.stops.filter((s) => s !== id) : old.stops.length < 60 ? [...old.stops, id] : old.stops }));
  };

  // Спирките и маршрутът
  useEffect(() => {
    const m = lib.current;
    if (!ready || !m || !net) return;
    m.layer.clearLayers();
    if (route && route.path.length > 1) {
      m.L.polyline(route.path, { color: "#fff", weight: 9, opacity: 0.9, interactive: false }).addTo(m.layer);
      m.L.polyline(route.path, { color: d.color, weight: 5.5, interactive: false }).addTo(m.layer);
    }
    for (const [id, s] of Object.entries(net.stops)) {
      const i = d.stops.indexOf(id);
      const c = m.L.circleMarker(s.at, i >= 0 ? { radius: 9, color: d.color, weight: 4, fillColor: "#fff", fillOpacity: 1 } : { radius: 5, color: "#4b6475", weight: 2, fillColor: "#fff", fillOpacity: 0.95 });
      const tip = document.createElement("span");
      tip.textContent = i >= 0 ? `${i + 1}. ${bg ? s.bg : s.en}` : bg ? s.bg : s.en;
      c.bindTooltip(tip, { direction: "top" }).on("click", () => toggle(id)).addTo(m.layer);
    }
  }, [ready, net, route, d.stops, d.color, bg]);

  const list = useMemo(() => {
    if (!net) return [];
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return Object.entries(net.stops).filter(([id, s]) => !d.stops.includes(id) && (s.bg.toLowerCase().includes(q) || s.en.toLowerCase().includes(q) || id === q)).slice(0, 6);
  }, [net, query, d.stops]);

  const shift = (i: number, by: number) => {
    const s = [...d.stops];
    const j = i + by;
    if (j < 0 || j >= s.length) return;
    [s[i], s[j]] = [s[j], s[i]];
    set({ stops: s });
  };
  const show = (x: OwnLine) => {
    if (!net) return;
    set({ number: x.number, note: x.note ?? "", color: x.color, model: x.model, headway: x.headway, stops: x.stops.filter((s) => net.stops[s]) });
    lib.current?.map.fitBounds(x.stops.filter((s) => net.stops[s]).map((s) => net.stops[s].at), { padding: [30, 30], animate: false });
    box.current?.scrollIntoView({ block: "center" });
  };
  /** Измислената линия отива в 3D пътуването през паметта на раздела */
  const ride = (x: Pick<Draft, "number" | "color" | "stops">) => {
    if (!net || !graph) return;
    const stops = x.stops.filter((s) => net.stops[s]);
    const p = planRoute(net, graph, stops);
    if (stops.length < 2) return;
    sessionStorage.setItem("own-line", JSON.stringify({ id: x.number || "?", color: x.color, dirs: [{ stops, km: p.km, path: p.path }] }));
    router.push(`/${lang}/lines/ride?net=own`);
  };
  const errors: Record<string, string> = {
    login: bg ? "Влез в профила си и опитай пак." : "Sign in and try again.",
    not_approved: bg ? "Профилът ти още чака одобрение." : "Your profile is still waiting for approval.",
    rate_limit: bg ? "Стигна лимита от 5 линии за един ден. Опитай утре." : "You reached the limit of 5 lines a day. Try tomorrow.",
    bad: bg ? "Провери номера и спирките." : "Check the number and the stops.",
    own: bg ? "За своята линия не можеш да гласуваш." : "You cannot vote for your own line.",
    generic: bg ? "Не се запази. Опитай пак след малко." : "Not saved. Try again in a moment.",
  };
  const save = () =>
    start(async () => {
      if (!route) return;
      const r = await saveOwnLineAction({ ...d, km: route.km, minutes: route.minutes }).catch(() => ({ error: "generic" as const }));
      if ("error" in r) return setMsg({ ok: false, text: errors[r.error] });
      setMsg({ ok: true, text: bg ? "Линията е публикувана. Останалите вече могат да гласуват." : "Your line is published. Others can vote now." });
      router.refresh();
    });
  const vote = (x: OwnLine, yes: boolean) => {
    const cur = x.id in votes ? votes[x.id] : x.my_vote;
    const next = cur === yes ? null : yes;
    setVotes({ ...votes, [x.id]: next });
    start(async () => {
      const r = await voteOwnLineAction(x.id, next).catch(() => ({ error: "generic" as const }));
      if ("error" in r) {
        setVotes((v) => ({ ...v, [x.id]: cur }));
        setMsg({ ok: false, text: errors[r.error] });
      }
    });
  };
  const remove = (x: OwnLine) => {
    if (!confirm(bg ? `Да изтрия ли линия ${x.number}?` : `Delete line ${x.number}?`)) return;
    start(async () => {
      const r = await deleteOwnLineAction(x.id).catch(() => ({ error: "generic" as const }));
      if ("error" in r) setMsg({ ok: false, text: errors[r.error] });
      else router.refresh();
    });
  };

  const m = model(d.model);
  const last = nameOf(d.stops[d.stops.length - 1] ?? "");
  const look: Look = useMemo(() => ({ m, paint: m.paint, plate: m.plate(m.num), line: d.number, dest: last }), [m, d.number, last]);
  const sign = useMemo(() => [{ line: d.number || "?", place: last || (bg ? "Избери спирки" : "Pick stops"), number: "" }], [d.number, last, bg]);
  const enough = d.stops.length > 1 && !!route;
  const input = "mt-1 min-h-11 w-full rounded-xl border border-line bg-canvas px-3 text-base";
  const icon = "grid size-11 shrink-0 place-items-center rounded-lg font-semibold hover:bg-line disabled:opacity-30";
  const facts: [string, string][] = enough
    ? [
        [nf(route.km, bg), bg ? "км в едната посока" : "km one way"],
        [String(route.minutes), bg ? "минути път" : "minutes"],
        [String(d.stops.length), bg ? "спирки" : "stops"],
        [String(fleetFor(route.minutes, d.headway)), bg ? "коли трябват" : "buses needed"],
      ]
    : [];

  return (
    <>
      <Defs />
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-4">
          <div className="site-map relative isolate h-[58dvh] min-h-[380px] overflow-hidden rounded-card">
            <div ref={box} className="size-full" role="application" aria-label={bg ? "Карта на спирките" : "Map of the stops"} />
            {!ready && <p role={failed ? "alert" : "status"} className="absolute inset-0 z-[500] grid place-items-center p-6 text-center font-semibold">{failed ? (bg ? "Картата не се зареди. Отвори страницата пак." : "The map did not load. Reload the page.") : bg ? "Картата се зарежда…" : "Loading the map…"}</p>}
          </div>
          {enough && (
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {facts.map(([n, t]) => (
                <div key={t} className="flex flex-col-reverse rounded-xl border border-line bg-surface px-3 py-2.5">
                  <dt className="text-sm text-muted">{t}</dt>
                  <dd className="num text-2xl font-extrabold">{n}</dd>
                </div>
              ))}
            </dl>
          )}
          {enough && route.straight && <p className="rounded-xl bg-canvas px-3 py-2 text-sm">{bg ? "Между някои спирки няма автобусен път в картата, там линията е права." : "Some stops have no known bus road between them; that part is drawn straight."}</p>}
          <LedSign items={sign} lang={lang} plain />
          <BusStage look={look} lang={lang} />
        </div>

        <div className="space-y-4 rounded-card border border-line bg-surface p-4 shadow-card">
          <div className="grid grid-cols-[6rem_1fr] gap-3">
            <label className="block text-sm font-semibold">
              {bg ? "Номер" : "Number"}
              <input value={d.number} onChange={(e) => set({ number: e.target.value.slice(0, 4).toUpperCase() })} maxLength={4} autoComplete="off" placeholder="99" className={`${input} num`} />
            </label>
            <label className="block text-sm font-semibold">
              {bg ? "На колко минути" : "Every … minutes"}
              <select value={d.headway} onChange={(e) => set({ headway: Number(e.target.value) })} className={input}>
                {[5, 8, 10, 12, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-sm font-semibold">
            {bg ? "Какъв автобус пускаш" : "Which bus runs on it"}
            <select value={d.model} onChange={(e) => set({ model: e.target.value })} className={input}>
              {PAPER_MODELS.map((x) => <option key={x.id} value={x.id}>{x.name} ({nf(x.parts[x.parts.length - 1][1], bg)} {bg ? "м" : "m"})</option>)}
            </select>
          </label>
          <fieldset>
            <legend className="text-sm font-semibold">{bg ? "Цвят" : "Colour"}</legend>
            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
              {COLORS.map((c, i) => (
                <button key={c} type="button" aria-label={`${bg ? "Цвят" : "Colour"} ${i + 1}`} aria-pressed={d.color === c} onClick={() => set({ color: c })} className="h-11 rounded-lg ring-offset-2 ring-offset-surface aria-pressed:ring-2 aria-pressed:ring-ink" style={{ background: c }} />
              ))}
            </div>
          </fieldset>
          <div>
            <label className="block text-sm font-semibold">
              {bg ? "Спирки" : "Stops"}
              <input value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" placeholder={bg ? "Търси или натисни на картата" : "Search or tap the map"} className={input} />
            </label>
            {list.length > 0 && (
              <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
                {list.map(([id, s]) => <li key={id}><button type="button" onClick={() => { toggle(id); setQuery(""); }} className="min-h-11 w-full px-3 py-1.5 text-left hover:bg-canvas">+ {bg ? s.bg : s.en} <span className="num text-sm text-muted">{id}</span></button></li>)}
              </ul>
            )}
            {query.trim().length > 1 && !list.length && net && <p className="mt-1 text-sm text-muted">{bg ? "Няма такава спирка." : "No such stop."}</p>}
            {d.stops.length > 0 ? (
              <ol className="mt-2 max-h-72 divide-y divide-line overflow-y-auto overscroll-contain rounded-xl bg-canvas">
                {d.stops.map((id, i) => (
                  <li key={id} className="flex items-center gap-1 pl-3">
                    <span className="num w-6 shrink-0 text-sm font-bold" style={{ color: "var(--color-muted)" }}>{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{nameOf(id)}</span>
                    <button type="button" onClick={() => shift(i, -1)} disabled={!i} aria-label={`${nameOf(id)}: ${bg ? "нагоре" : "up"}`} className={icon}>↑</button>
                    <button type="button" onClick={() => toggle(id)} aria-label={`${bg ? "Махни" : "Remove"} ${nameOf(id)}`} className={icon}>✕</button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-muted">{bg ? "Натискай спирките в реда, в който автобусът минава." : "Tap the stops in the order the bus visits them."}</p>
            )}
            {d.stops.length > 1 && (
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => set({ stops: d.stops.toReversed() })} className="min-h-11 flex-1 rounded-xl bg-canvas px-3 text-sm font-semibold hover:bg-line">⇄ {bg ? "Обърни" : "Reverse"}</button>
                <button type="button" onClick={() => confirm(bg ? "Да изчистя ли всички спирки?" : "Clear all stops?") && set({ stops: [] })} className="min-h-11 flex-1 rounded-xl bg-canvas px-3 text-sm font-semibold hover:bg-line">{bg ? "Изчисти" : "Clear"}</button>
              </div>
            )}
          </div>
          <label className="block text-sm font-semibold">
            {bg ? "Защо е нужна (по желание)" : "Why it is needed (optional)"}
            <textarea value={d.note} onChange={(e) => set({ note: e.target.value.slice(0, 140) })} rows={2} maxLength={140} className={`${input} py-2`} />
          </label>
          <button type="button" onClick={() => ride(d)} disabled={!enough} className="min-h-12 w-full rounded-xl bg-canvas px-4 font-semibold hover:bg-line disabled:opacity-50">▶ {bg ? "Пътувай по нея в 3D" : "Ride it in 3D"}</button>
          {!saved && <p role="status" className="rounded-xl bg-canvas px-3 py-2 text-sm">{bg ? "Публикуването и гласуването още не работят. Линията ти се пази на това устройство." : "Publishing and voting are not available yet. Your line is kept on this device."}</p>}
          {saved && (
            <button type="button" onClick={save} disabled={!enough || !d.number.trim() || busy} className="min-h-12 w-full rounded-xl bg-sea-500 px-4 font-semibold text-white hover:bg-sea-600 disabled:opacity-50">
              {busy ? (bg ? "Публикува се…" : "Publishing…") : bg ? "Публикувай за гласуване" : "Publish for voting"}
            </button>
          )}
          {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm font-semibold ${msg.ok ? "bg-canvas" : "bg-red-100 text-red-900"}`}>{msg.text}</p>}
        </div>
      </div>

      {saved && (
        <section className="mt-10">
          <h2 className="font-display text-2xl">{bg ? "Линиите на спотърите" : "Lines by spotters"}</h2>
          {!saved.length && <p className="mt-2 text-muted">{bg ? "Още няма публикувани линии. Твоята може да е първата." : "No lines yet. Yours can be the first."}</p>}
          <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {saved.map((x) => {
              const mineVote = x.id in votes ? votes[x.id] : x.my_vote;
              const yes = x.yes - Number(x.my_vote === true) + Number(mineVote === true);
              const no = x.no - Number(x.my_vote === false) + Number(mineVote === false);
              const share = yes + no ? Math.round((yes / (yes + no)) * 100) : 0;
              return (
                <li key={x.id} className="flex flex-col rounded-card border border-line bg-surface p-4 shadow-card">
                  <div className="flex items-start gap-3">
                    <span className="num grid h-11 min-w-12 shrink-0 place-items-center rounded-xl px-2 text-lg font-extrabold" style={{ background: x.color, color: inkOn(x.color) }}>{x.number}</span>
                    <div className="min-w-0">
                      <p className="font-semibold leading-snug">{net ? `${nameOf(x.stops[0])} – ${nameOf(x.stops[x.stops.length - 1])}` : "…"}</p>
                      <p className="mt-0.5 text-sm text-muted">{nf(Number(x.km), bg)} {bg ? "км" : "km"} · {x.minutes} {bg ? "мин" : "min"} · {x.stops.length} {bg ? "спирки" : "stops"} · {bg ? `на ${x.headway} мин` : `every ${x.headway} min`}</p>
                      <p className="text-sm text-muted">{model(x.model).name}{x.author ? ` · ${x.author}` : ""}</p>
                    </div>
                  </div>
                  {x.note && <p className="mt-3 break-words">{x.note}</p>}
                  <div className="mt-auto pt-4">
                    <p className="text-sm font-semibold">{x.mine ? (bg ? "Твоята линия" : "Your line") : bg ? "Би ли се возил/а?" : "Would you ride it?"}{yes + no > 0 && <span className="font-normal text-muted"> · {bg ? `${share} % казват да` : `${share}% say yes`}</span>}</p>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      {([[true, bg ? "Да" : "Yes", yes], [false, bg ? "Не" : "No", no]] as const).map(([v, t, n]) => (
                        <button key={t} type="button" disabled={x.mine} aria-pressed={mineVote === v} onClick={() => vote(x, v)} className="min-h-11 rounded-xl bg-canvas px-3 font-semibold hover:bg-line disabled:hover:bg-canvas aria-pressed:bg-sea-500 aria-pressed:text-white">{t} <span className="num">{n}</span></button>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 text-sm font-semibold text-sea-600">
                      <button type="button" onClick={() => show(x)} className="min-h-11 hover:underline">{bg ? "Виж на картата" : "Show on the map"}</button>
                      <button type="button" onClick={() => ride(x)} className="min-h-11 hover:underline">{bg ? "Пътувай" : "Ride"}</button>
                      {(x.mine || admin) && <button type="button" onClick={() => remove(x)} className="ml-auto min-h-11 text-red-600 hover:underline">{bg ? "Изтрий" : "Delete"}</button>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
