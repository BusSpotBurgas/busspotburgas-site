// Отделно от Cards.tsx: онзи файл е "use client" и сървърните страници не могат да четат стойности от него.
export type Tier = "legendary" | "rare" | "common";
export type CardItem = { fleet: string; model: string; color: string; tier: Tier; cover: string | null; mine: boolean; photos: number; /** спечелена през последната седмица */ fresh?: boolean };

export const TIER = {
  legendary: { bg: "Легендарна", en: "Legendary", icon: "💎", frame: "from-amber-300 via-yellow-200 to-amber-500", ring: "ring-amber-400", text: "text-amber-700", glow: "shadow-[0_0_18px_rgba(251,191,36,0.55)]" },
  rare: { bg: "Рядка", en: "Rare", icon: "🔮", frame: "from-violet-400 via-fuchsia-300 to-violet-600", ring: "ring-violet-400", text: "text-violet-700", glow: "shadow-[0_0_14px_rgba(167,139,250,0.5)]" },
  common: { bg: "Обикновена", en: "Common", icon: "🃏", frame: "from-slate-300 via-slate-100 to-slate-400", ring: "ring-slate-300", text: "text-slate-600", glow: "" },
} as const;
