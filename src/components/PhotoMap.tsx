"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { MapMarker } from "@/lib/photo-map";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Карта на Бургас (OpenStreetMap) с точка за всяко място със снимки. */
export function PhotoMap({ markers, lang, thumbBase, photosLabel }: { markers: MapMarker[]; lang: string; thumbBase: string; photosLabel: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !ref.current) return;
      map = L.map(ref.current, { scrollWheelZoom: true }).setView([42.505, 27.47], 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(map);
      const max = Math.max(1, ...markers.map((m) => m.count));
      for (const m of markers) {
        const thumbs = m.photos
          .map(
            (p) =>
              `<a href="/${lang}/photo/${p.id}" style="position:relative;display:block"><img src="${thumbBase}/${p.id}/thumb" alt="" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px" loading="lazy"/><span style="position:absolute;left:3px;top:3px;background:#fff;border-radius:4px;padding:0 4px;font:700 11px Arial">${esc(p.fleet)}</span></a>`
          )
          .join("");
        const html = `<div style="width:220px"><b style="font-size:14px">${esc(m.name)}</b><div style="color:#667;font-size:12px;margin:2px 0 6px">${m.count} ${esc(photosLabel)}</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px">${thumbs}</div></div>`;
        L.circleMarker([m.lat, m.lon], {
          radius: 7 + Math.round((m.count / max) * 11),
          color: "#ffffff",
          weight: 2,
          fillColor: "#0B6FA4",
          fillOpacity: 0.85,
        })
          .bindPopup(html, { maxWidth: 240 })
          .bindTooltip(`${m.name} · ${m.count}`)
          .addTo(map);
      }
      if (markers.length) map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lon] as [number, number])).pad(0.2), { maxZoom: 15 });
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [markers, lang, thumbBase, photosLabel]);
  return <div ref={ref} className="h-[65dvh] min-h-[360px] w-full overflow-hidden rounded-card border border-line shadow-card" />;
}
