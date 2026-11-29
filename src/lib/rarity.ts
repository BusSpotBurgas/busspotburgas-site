// Рядкост на кола – изчислява се от снимките в сайта (не е оценка на спотърите).

export type RarityLevel = "wanted" | "rare" | "uncommon" | "common";

type P = { user_id: string | null; created_at: string; shot_on?: string | null };

/**
 * 🔍 издирва се – няма нито една снимка
 * 💎 рядка – до 2 снимки или последната е преди повече от 3 месеца
 * 🔹 не се снима често – до 5 снимки или последната е преди повече от месец
 * 📸 често снимана – всичко останало
 */
export function vehicleRarity(photos: P[], now = new Date()) {
  const n = photos.length;
  const spotters = new Set(photos.map((p) => p.user_id).filter(Boolean)).size;
  const last = photos.reduce<number | null>((m, p) => {
    const t = Date.parse(p.shot_on ? `${p.shot_on}T12:00:00Z` : p.created_at);
    return Number.isNaN(t) ? m : m === null ? t : Math.max(m, t);
  }, null);
  const days = last === null ? null : Math.max(0, Math.floor((now.getTime() - last) / 864e5));
  const level: RarityLevel = n === 0 ? "wanted" : n <= 2 || (days ?? 0) > 90 ? "rare" : n <= 5 || (days ?? 0) > 30 ? "uncommon" : "common";
  return { level, photos: n, spotters, days };
}

export const RARITY_ICON: Record<RarityLevel, string> = { wanted: "🔍", rare: "💎", uncommon: "🔹", common: "📸" };

/** „днес“, „5 дни“, „3 мес.“, „2 г.“ */
export function agoText(days: number, lang: string) {
  const bg = lang !== "en";
  if (days < 1) return bg ? "днес" : "today";
  if (days < 30) return bg ? `преди ${days} дни` : `${days} days ago`;
  if (days < 365) return bg ? `преди ${Math.floor(days / 30)} мес.` : `${Math.floor(days / 30)} mo ago`;
  return bg ? `преди ${Math.floor(days / 365)} г.` : `${Math.floor(days / 365)} y ago`;
}
