import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "busspotburgas",
    short_name: "busspot",
    description: "Спотъри на Бургасбус – снимки, титуляри, точки и класации.",
    lang: "bg",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFFFFF",
    theme_color: "#FFFFFF",
    categories: ["travel", "photo", "social"],
    // Задържане на иконата (Android)
    shortcuts: [
      { name: "Качи снимка", url: "/upload", icons: [{ src: "/icons/go-upload.png", sizes: "96x96", type: "image/png" }] },
      { name: "София на живо", short_name: "На живо", url: "/live", icons: [{ src: "/icons/go-live.png", sizes: "96x96", type: "image/png" }] },
      { name: "Автопарк", url: "/fleet", icons: [{ src: "/icons/go-fleet.png", sizes: "96x96", type: "image/png" }] },
    ],
    // „Сподели → busspot“ от галерията (Android) – поема го sw.js
    share_target: {
      action: "/api/share",
      method: "POST",
      enctype: "multipart/form-data",
      params: { files: [{ name: "photos", accept: ["image/jpeg", "image/png", "image/webp"] }] },
    },
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
