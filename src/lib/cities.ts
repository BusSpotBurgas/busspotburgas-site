/** Градовете в падащото меню за профила (само от списъка – без свободен текст). */
export const CITY_GROUPS: { label: { bg: string; en: string }; cities: string[] }[] = [
  {
    label: { bg: "Бургаска област", en: "Burgas province" },
    cities: ["Бургас", "Айтос", "Камено", "Карнобат", "Малко Търново", "Несебър", "Поморие", "Приморско", "Руен", "Созопол", "Средец", "Сунгурларе", "Царево"],
  },
  {
    label: { bg: "Други градове", en: "Other cities" },
    cities: [
      "Благоевград", "Варна", "Велико Търново", "Видин", "Враца", "Габрово", "Добрич", "Кърджали", "Кюстендил", "Ловеч", "Монтана",
      "Пазарджик", "Перник", "Плевен", "Пловдив", "Разград", "Русе", "Силистра", "Сливен", "Смолян", "София", "Стара Загора",
      "Търговище", "Хасково", "Шумен", "Ямбол",
    ],
  },
  {
    label: { bg: "Друго", en: "Other" },
    cities: ["Друго населено място", "Чужбина"],
  },
];

export const CITIES: string[] = CITY_GROUPS.flatMap((g) => g.cities);

/** Дължина на „За мен“. */
export const BIO_MIN = 15;
export const BIO_MAX = 300;

const ALIASES: Record<string, string> = {
  burgas: "Бургас", burga: "Бургас", bourgas: "Бургас", "гр. бургас": "Бургас", "гр.бургас": "Бургас",
  varna: "Варна", sofia: "София", plovdiv: "Пловдив", pomorie: "Поморие", aytos: "Айтос", nesebar: "Несебър", sozopol: "Созопол",
};

/** Градът от списъка (по име или по стар запис на латиница) или null. */
export function normalizeCity(c?: string | null): string | null {
  const s = (c ?? "").trim().replace(/\s+/g, " ");
  if (!s) return null;
  const hit = CITIES.find((x) => x.toLowerCase() === s.toLowerCase());
  return hit ?? ALIASES[s.toLowerCase()] ?? null;
}
