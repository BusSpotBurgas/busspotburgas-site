import "server-only";

import table from "@/data/old-fleet.json";
import type { Silhouette } from "./fleet";

type Names = [bg: string, en: string];
export type OldCar = {
  id: number;
  plates: string[];
  no: string | null;
  type: string | null;
  built: number | null;
  since: number | null;
  end: number | null;
  scrap: number | null;
  fate: "stopped" | "abandoned" | "scrapped" | "transferred" | "moved" | "unknown";
  from: Names | null;
  to: Names | null;
  extra: Names[];
};
export type OldModel = { slug: string; bg: string; en: string; silhouette: Silhouette; color: string; cars: OldCar[] };

/** Старият автопарк по данни от busphoto.eu. Файлът се прави с „npm run fleet:old“. */
export const OLD_FLEET = table as unknown as OldModel[];
export const OLD_COUNT = OLD_FLEET.reduce((n, m) => n + m.cars.length, 0);
export const getOldModel = (slug: string) => OLD_FLEET.find((m) => m.slug === slug) ?? null;

export const FATE: Record<OldCar["fate"], Names> = {
  scrapped: ["Бракувана", "Scrapped"],
  moved: ["В друг град", "Moved to another city"],
  transferred: ["Прехвърлена в града", "Transferred within the city"],
  stopped: ["Спряна", "Out of service"],
  abandoned: ["Изоставена", "Abandoned"],
  unknown: ["Съдбата не е известна", "Fate unknown"],
};

const min = (list: (number | null)[]) => list.reduce<number | null>((a, b) => (b !== null && (a === null || b < a) ? b : a), null);
export const firstYear = (m: OldModel) => min(m.cars.map((c) => c.since)) ?? min(m.cars.map((c) => c.built));
export const lastYear = (m: OldModel) => m.cars.reduce<number | null>((a, c) => (c.end !== null && (a === null || c.end > a) ? c.end : a), null);

/** „1985–1998“, „от 1985“, „до 1998“ или null */
export function period(from: number | null, to: number | null, bg: boolean) {
  if (from && to) return from === to ? `${from}` : `${from}–${to}`;
  if (from) return bg ? `от ${from}` : `from ${from}`;
  if (to) return bg ? `до ${to}` : `until ${to}`;
  return null;
}
