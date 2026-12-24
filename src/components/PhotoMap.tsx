"use client";

import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { addTiles } from "@/lib/map-base";
import type { MapMarker } from "@/lib/photo-map";

type Group = { lat: number; lon: number; count: number; items: MapMarker[] };
type Picked = { name: string; more: number; count: number; photos: MapMarker["photos"] };

/** Под това разстояние (в пиксели) местата се събират в едно, за да не се застъпват */
const NEAR = 54;
const MAX_ZOOM = 16;

/** Къде са 90% от снимките – така картата се отваря в града, а не толкова далече, че да хване и най-далечното място. */
function mainArea(markers: MapMarker[]): [[number, number], [number, number]] {
  const total = markers.reduce((n, m) => n + m.count, 0);
  const at = (key: "lat" | "lon", q: number) => {
    let seen = 0;
    const sorted = [...markers].sort((a, b) => a[key] - b[key]);
    for (const m of sorted) {
      seen += m.count;
      if (seen >= total * q) return m[key];
    }
    return sorted[sorted.length - 1][key];
  };
  return [
    [at("lat", 0.05), at("lon", 0.05)],
    [at("lat", 0.95), at("lon", 0.95)],
  ];
}

/** Карта на Бургас: кръгла снимка и брой за всяко място; близките места се събират и се разделят при приближаване. */
export function PhotoMap({ markers, lang, thumbBase, photosLabel }: { markers: MapMarker[]; lang: string; thumbBase: string; photosLabel: string }) {
  const bg = lang !== "en";
  const ref = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);

  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !ref.current) return;
      const m = (map = L.map(ref.current, { scrollWheelZoom: false, zoomControl: false }).setView([42.505, 27.47], 12));
      L.control.zoom({ position: "topright", zoomInTitle: bg ? "Приближи" : "Zoom in", zoomOutTitle: bg ? "Отдалечи" : "Zoom out" }).addTo(m);
      addTiles(L, m);
      // Колелцето на мишката приближава чак след натискане на картата, за да не спира превъртането на страницата
      m.on("click", () => {
        m.scrollWheelZoom.enable();
        setPicked(null);
      });
      m.on("mouseout", () => m.scrollWheelZoom.disable());
      if (markers.length) m.fitBounds(L.latLngBounds(mainArea(markers)).pad(0.1), { maxZoom: 15, animate: false });

      const layer = L.layerGroup().addTo(m);
      const sorted = [...markers].sort((a, b) => b.count - a.count);
      const max = Math.max(1, sorted[0]?.count ?? 1);

      const open = (g: Group) =>
        setPicked({ name: g.items[0].name, more: g.items.length - 1, count: g.count, photos: g.items.flatMap((i) => i.photos).slice(0, 24) });

      const draw = () => {
        layer.clearLayers();
        const zoom = m.getZoom();
        const groups: (Group & { x: number; y: number })[] = [];
        for (const it of sorted) {
          const p = m.project([it.lat, it.lon], zoom);
          const g = groups.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < NEAR);
          if (g) {
            g.items.push(it);
            g.count += it.count;
          } else groups.push({ lat: it.lat, lon: it.lon, count: it.count, items: [it], x: p.x, y: p.y });
        }
        for (const g of groups) {
          const size = 42 + Math.round(Math.sqrt(Math.min(1, g.count / max)) * 16);
          const el = document.createElement("div");
          el.className = "photo-pin";
          const img = document.createElement("img");
          img.src = `${thumbBase}/${g.items[0].photos[0]?.id}/thumb`;
          img.alt = "";
          const n = document.createElement("span");
          n.textContent = String(g.count);
          el.append(img, n);
          const places = g.items.length > 1 ? ` +${g.items.length - 1}` : "";
          L.marker([g.lat, g.lon], {
            icon: L.divIcon({ html: el, className: "", iconSize: [size, size] }),
            title: `${g.items[0].name}${places} · ${g.count} ${photosLabel}`,
            riseOnHover: true,
            zIndexOffset: g.count,
          })
            .on("click", () => {
              const box = L.latLngBounds(g.items.map((i) => [i.lat, i.lon] as [number, number])).pad(0.25);
              if (g.items.length > 1 && zoom < MAX_ZOOM) {
                setPicked(null);
                m.setView(box.getCenter(), Math.min(MAX_ZOOM, Math.max(zoom + 2, m.getBoundsZoom(box))));
              } else open(g);
            })
            .addTo(layer);
        }
      };
      draw();
      m.on("zoomend", draw);
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [markers, bg, thumbBase, photosLabel]);

  return (
    <div className="site-map relative isolate h-[65dvh] min-h-[400px] w-full overflow-hidden rounded-card">
      <div ref={ref} className="size-full" />
      {picked && (
        <section aria-label={picked.name} className="map-sheet absolute inset-x-2 bottom-6 z-[1001] rounded-2xl bg-surface p-3 shadow-lift sm:inset-x-auto sm:left-3 sm:w-[26rem]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0" aria-live="polite">
              <h2 className="truncate font-display text-lg leading-tight">
                {picked.name}
              </h2>
              <p className="text-sm text-muted">
                {picked.count} {photosLabel}
                {picked.more > 0 && (bg ? ` · и още ${picked.more} ${picked.more === 1 ? "място" : "места"} наблизо` : ` · and ${picked.more} more nearby`)}
              </p>
            </div>
            <button type="button" onClick={() => setPicked(null)} aria-label={bg ? "Затвори" : "Close"} className="-mr-1 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-canvas">
              ✕
            </button>
          </div>
          <ul key={picked.name + picked.count} className="mt-2 flex snap-x gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:thin]">
            {picked.photos.map((p) => (
              <li key={p.id} className="w-32 shrink-0 snap-start">
                <Link href={`/${lang}/photo/${p.id}`} className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${thumbBase}/${p.id}/thumb`} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-xl bg-canvas object-cover" />
                  <span className="num mt-1 block text-sm">{p.fleet}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
