// 🛍 Магазин – общо за сървъра и браузъра: как изглежда всеки предмет (CSS клас / емоджи) и заслужените титли.
// Цените и наличността идват от базата (shop_items); тук е само външният вид.

export type Slot = "frame" | "name" | "cover" | "title" | "badge" | "bg";
export const SLOTS: Slot[] = ["frame", "name", "cover", "title", "badge", "bg"];
export type Rarity = "common" | "rare" | "epic" | "legendary";

export type Equip = { frame: string | null; name: string | null; cover: string | null; title: string | null; badge: string | null; bg?: string | null };
export const NO_EQUIP: Equip = { frame: null, name: null, cover: null, title: null, badge: null, bg: null };

/** CSS клас за рамка / име / корица по id на предмета */
export const frameClass = (id: string | null | undefined) => (id ? `fr ${id.replace("fr_", "fr-")}` : "");
export const nameClass = (id: string | null | undefined) => (id ? id.replace("nm_", "nm-") : "");
/** фон на профилната страница */
export const bgClass = (id: string | null | undefined) => (id ? `pbg ${id.replace("bg_", "pbg-")}` : "");
export const coverClass = (id: string | null | undefined) => (id ? `cv ${id.replace("cv_", "cv-")}` : "");

export const BADGE_EMOJI: Record<string, string> = {
  bd_bus: "🚌", bd_fire: "🔥", bd_bolt: "⚡", bd_star: "⭐", bd_moon: "🌙", bd_gem: "💎", bd_crown: "👑", bd_tree: "🎄", bd_admin: "🚦",
};

/** „Диспечерската“: комплект, който само админ може да носи (миграция 0054) */
export const ADMIN_SET: Equip = { frame: "fr_admin", name: "nm_admin", cover: "cv_admin", title: "tt_admin", badge: "bd_admin", bg: "bg_admin" };

/** Титли: купени (tt_*) и заслужени (et_*) */
export const TITLES: Record<string, { bg: string; en: string }> = {
  tt_hunter: { bg: "📸 Ловец на кадри", en: "📸 Shot hunter" },
  tt_ontime: { bg: "⏰ Винаги навреме", en: "⏰ Always on time" },
  tt_depot: { bg: "🔧 Човекът от депото", en: "🔧 The depot guy" },
  tt_driver: { bg: "🧑‍✈️ Почетен шофьор", en: "🧑‍✈️ Honorary driver" },
  tt_ticket: { bg: "🎟 Помня хартиения билет", en: "🎟 I remember paper tickets" },
  tt_oldnet: { bg: "🗺 Помня старите линии", en: "🗺 I remember the old lines" },
  tt_ikarus: { bg: "🚍 От времето на Икарусите", en: "🚍 From the Ikarus days" },
  tt_veteran: { bg: "🕰 Ветеран на спирката", en: "🕰 Bus stop veteran" },
  tt_annals: { bg: "📜 Летописец на Бургас", en: "📜 Chronicler of Burgas" },
  tt_king18: { bg: "🚌 Кралят на 18-метровите", en: "🚌 King of the artics" },
  tt_legend: { bg: "🏆 Легенда на Бургасбус", en: "🏆 Burgasbus legend" },
  tt_santa: { bg: "🎅 Дядо Коледа на спотърите", en: "🎅 Spotters' Santa" },
  tt_admin: { bg: "🎧 Дежурен диспечер", en: "🎧 Dispatcher on duty" },
  tt_admin2: { bg: "🔑 Ключът от депото", en: "🔑 Keeper of the depot key" },
  et_night: { bg: "🌙 Нощен ловец", en: "🌙 Night hunter" },
  et_trolley: { bg: "🚎 Тролейбусен фен", en: "🚎 Trolleybus fan" },
  et_100: { bg: "💯 Сто снимки", en: "💯 Hundred shots" },
  et_first: { bg: "🥇 Пионер", en: "🥇 Pioneer" },
  et_inside: { bg: "🪑 Вътрешен човек", en: "🪑 Insider" },
  et_special: { bg: "🌟 Художник", en: "🌟 Artist" },
  et_archive: { bg: "🎞 Архивар", en: "🎞 Archivist" },
  et_oldnet: { bg: "🧭 Свидетел на старата мрежа", en: "🧭 Witness of the old network" },
  et_mission: { bg: "🎯 Мисионер", en: "🎯 Mission master" },
  et_streak: { bg: "🔥 Верен спотър", en: "🔥 Loyal spotter" },
  et_keeper: { bg: "🛡 Пазител", en: "🛡 Keeper" },
  et_lines: { bg: "🗺 Обиколил всички линии", en: "🗺 Rode every line" },
  et_models: { bg: "🧩 Колекционер", en: "🧩 Collector" },
};

/** Как се отключват заслужените титли */
export const EARNED_HOW: Record<string, { bg: string; en: string }> = {
  et_night: { bg: "10 одобрени нощни снимки", en: "10 approved night photos" },
  et_trolley: { bg: "10 снимки на тролейбуси", en: "10 trolleybus photos" },
  et_100: { bg: "100 одобрени снимки", en: "100 approved photos" },
  et_first: { bg: "10 пъти първата снимка на кола", en: "First photo of 10 buses" },
  et_inside: { bg: "20 снимки отвътре", en: "20 interior photos" },
  et_special: { bg: "3 снимки „Специален кадър“", en: "3 special shots" },
  et_archive: { bg: "10 одобрени снимки с бонус „Стара снимка“", en: "10 approved photos with the “Old photo” bonus" },
  et_oldnet: { bg: "5 стари снимки отпреди 25.11.2016 г.", en: "5 old photos taken before 25 Nov 2016" },
  et_mission: { bg: "10 изпълнени предизвикателства", en: "10 completed challenges" },
  et_streak: { bg: "30 поредни дни в сайта", en: "30 days in a row" },
  et_keeper: { bg: "Собственик на 3 коли", en: "Owner of 3 buses" },
  et_lines: { bg: "Снимка на всяка линия", en: "A photo on every line" },
  et_models: { bg: "Снимка на всеки модел", en: "A photo of every model" },
};

export const titleText = (id: string | null | undefined, lang: string) => (id && TITLES[id] ? (lang === "en" ? TITLES[id].en : TITLES[id].bg) : "");

export const RARITY_UI: Record<Rarity, { bg: string; en: string; chip: string; ring: string }> = {
  common: { bg: "Обикновен", en: "Common", chip: "bg-slate-100 text-slate-700", ring: "border-slate-200" },
  rare: { bg: "Рядък", en: "Rare", chip: "bg-sky-100 text-sky-800", ring: "border-sky-300" },
  epic: { bg: "Епичен", en: "Epic", chip: "bg-violet-100 text-violet-800", ring: "border-violet-300" },
  legendary: { bg: "Легендарен", en: "Legendary", chip: "bg-gradient-to-r from-amber-200 to-orange-200 text-amber-900", ring: "border-amber-400" },
};
