import type { MetadataRoute } from "next";
import { getFleet } from "@/lib/fleet";

const base = process.env.URL ?? "https://busspotburgas.netlify.app";

/** Само страниците, които гост може да види. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fleet = await getFleet();
  const paths = ["", "/fleet", "/map", "/missing", "/models", "/updates", "/help", "/rules", "/privacy", ...fleet.vehicles.map((v) => `/bus/${encodeURIComponent(v.fleet_number)}`)];
  return paths.map((p) => ({ url: `${base}/bg${p}`, alternates: { languages: { bg: `${base}/bg${p}`, en: `${base}/en${p}` } } }));
}
