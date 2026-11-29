"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

export type Point = { lat: number; lon: number } | null;

/** Малка карта: докосваш мястото, където си снимал → точка (може да се мести или маха). */
export function MapPicker({ value, onChange, clearLabel }: { value: Point; onChange: (p: Point) => void; clearLabel: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const marker = useRef<import("leaflet").CircleMarker | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !ref.current) return;
      const map = L.map(ref.current, { scrollWheelZoom: false }).setView(value ? [value.lat, value.lon] : [42.505, 27.47], value ? 16 : 12);
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(map);
      if (value) marker.current = L.circleMarker([value.lat, value.lon], { radius: 9, color: "#fff", weight: 3, fillColor: "#E4572E", fillOpacity: 1 }).addTo(map);
      map.on("click", (e) => cb.current({ lat: Math.round(e.latlng.lat * 1e5) / 1e5, lon: Math.round(e.latlng.lng * 1e5) / 1e5 }));
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      marker.current = null;
    };
    // картата се прави веднъж; точката се мести в долния ефект
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      const L = (await import("leaflet")).default;
      const map = mapRef.current;
      if (!map) return;
      if (!value) {
        marker.current?.remove();
        marker.current = null;
        return;
      }
      if (marker.current) marker.current.setLatLng([value.lat, value.lon]);
      else marker.current = L.circleMarker([value.lat, value.lon], { radius: 9, color: "#fff", weight: 3, fillColor: "#E4572E", fillOpacity: 1 }).addTo(map);
    })();
  }, [value]);

  return (
    <div className="space-y-1.5">
      <div ref={ref} className="h-60 w-full overflow-hidden rounded-xl border border-line" />
      {value && (
        <button type="button" onClick={() => onChange(null)} className="text-xs font-semibold text-scrapped hover:underline">
          ✕ {clearLabel}
        </button>
      )}
    </div>
  );
}
