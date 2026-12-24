import type { Map as LeafletMap } from "leaflet";

type Leaflet = typeof import("leaflet");

/** Основата на всички карти в сайта: OpenStreetMap; спокойните цветове и тъмният режим са в globals.css (.site-map). */
export function addTiles(L: Leaflet, map: LeafletMap) {
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);
}
