// Общо за браузъра и сървъра (без тайни).
import { supabaseUrl } from "./supabase/env";

export const PHOTO_KINDS = ["exterior", "interior", "cab", "depot"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

export const REJECT_REASONS = ["blurry", "dark", "low_quality", "cropped", "obstructed", "wrong_number", "wrong_line", "not_burgasbus", "people", "filters", "duplicate", "not_own", "other"] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

export const PHOTO_FILES = ["original", "display", "thumb"] as const;
export const FILE_LIMITS: Record<(typeof PHOTO_FILES)[number], number> = {
  original: 3_000_000, // под 3 MB лимита на резервното място в Supabase
  display: 1_500_000,
  thumb: 200_000,
};

/** Ключ за сравнение на реклами: без главни букви, кавички и интервали („Бургас Инвест″ = БургасИнвест). */
export const adKey = (s: string) => {
  const k = s.toLocaleLowerCase("bg").replace(/["'„“”″«»`]/g, "").replace(/\s+/g, "");
  return AD_SAME[k] ?? k;
};
/** Различни изписвания на една и съща реклама (на кирилица/латиница, с грешка) → един ключ. */
const AD_SAME: Record<string, string> = {
  грандплаза: "grandplaza",
  грантплаза: "grandplaza",
  grantplaza: "grandplaza",
  лабораториярамус: "рамус",
  ramus: "рамус",
};

/** Отделни думи, които значат „няма реклама“ (и написани на латиница) */
const NO_AD_WORDS = new Set(["", "няма", "нямa", "нема", "няма такава", "няма никаква", "без", "не", "нищо", "никаква", "липсва", "nqma", "niama", "nyama", "nema", "nqma takava", "bez", "ne", "nishto", "nikakva", "no", "none", "nothing", "n a", "na", "x", "х", "0"]);
/** „без реклама“, „няма никаква реклама“, „колата е без рекл.“, „nqma reklama“, „реклама няма“, „no advertisement“ … в началото на текста */
const NO_AD_RE =
  /^(?:(?:колата|автобусът|автобуса|рейсът|рейса|тролеят|тролея|тя|той|е|няма си|kolata|avtobusa|reisa|e) )*(?:(?:без|няма|нема|не е с|не е със|не носи|bez|nqma|niama|nyama|nema|ne e s)(?: (?:никаква|никакви|такава|друга|nikakva|nikakvi))? ?(?:рекл|rekl)\p{L}*|(?:рекл|rekl)\p{L}* ?(?:няма|нема|липсва|nqma|niama|nyama|nema|lipsva)|(?:no|without|w o|zero) ?(?:any )?(?:ads?(?= |$)|adv\p{L}*|reclam\p{L}*|rekl\p{L}*))/u;

/** Написал ли е човекът в полето за реклама, че реклама НЯМА? (тогава трябва отметката „Без реклама“) */
export const saysNoAd = (s: string) => {
  if (!s.trim()) return false;
  const k = s.toLocaleLowerCase("bg").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return NO_AD_WORDS.has(k) || NO_AD_RE.test(k);
};

/** Бонус точки, които админът дава при одобрение (същите суми са и в базата – admin_set_bonuses). */
export const BONUSES = {
  golden: { pts: 5, icon: "🌅" },
  weather: { pts: 5, icon: "❄️" },
  several: { pts: 5, icon: "🚌" },
  new_ad: { pts: 5, icon: "🎨" },
  detail: { pts: 5, icon: "🔍" },
  rare_line: { pts: 10, icon: "🔀" },
  quality: { pts: 10, icon: "⭐" },
  event: { pts: 10, icon: "🎉" },
  last_days: { pts: 15, icon: "👋" },
  archive: { pts: 15, icon: "🎞" },
  special: { pts: 25, icon: "🌟" },
} as const;
export type BonusKey = keyof typeof BONUSES;
export const BONUS_KEYS = Object.keys(BONUSES) as BonusKey[];

/** До толкова допълнителни автобуса на една снимка. */
export const MAX_ALSO = 4;
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Ден (ГГГГ-ММ-ДД) по българско време. */
/** Сега като ISO текст (помощна – за сървърните компоненти) */
export const isoNow = () => new Date().toISOString();
export const sofiaDay = (d: Date | string = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" }).format(new Date(d));

export const LINE_RE = /^[0-9A-Za-zА-Яа-я\- ]{1,12}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PhotoRow = {
  id: string;
  vehicle_id: number;
  user_id: string | null;
  author_name: string | null;
  status: "pending" | "approved" | "rejected";
  kind: PhotoKind;
  line: string;
  place: string;
  ad: string | null;
  no_ad?: boolean;
  challenge_ids?: number[];
  /** 🚧 линията е по променен маршрут */
  detour?: boolean;
  detour_note?: string | null;
  /** 🎨 нова реклама */
  new_ad?: boolean;
  /** 🛠 авария / на буксир */
  breakdown?: boolean;
  breakdown_note?: string | null;
  description: string | null;
  width: number | null;
  height: number | null;
  created_at: string;
  reject_reason: RejectReason | null;
  reject_note: string | null;
  edited_by_admin: boolean;
  is_night: boolean;
  is_rain: boolean;
  /** датата на снимане (ГГГГ-ММ-ДД), ако е посочена */
  shot_on: string | null;
  /** още автобуси на снимката (номера) */
  also_fleet: string[];
  /** точка на картата (по избор) */
  lat: number | null;
  lon: number | null;
  /** бонусите от админа */
  bonuses: string[];
  vehicles?: { fleet_number: string; model_id: string } | null;
  /** админът, който е одобрил или отхвърлил снимката (ако е записан) */
  reviewer?: { display_name: string | null } | null;
};

/** „Погледнете пак“: молбата за отказана снимка */
export type Appeal = { status: "open" | "accepted" | "refused" | "closed"; note: string | null };

/** 🤝 най-много хора, отбелязани на една снимка (и базата го пази) */
export const MAX_MATES = 3;

export const PHOTO_COLS =
  "id,vehicle_id,user_id,author_name,status,kind,line,place,ad,no_ad,challenge_ids,detour,detour_note,new_ad,breakdown,breakdown_note,description,width,height,created_at,reject_reason,reject_note,edited_by_admin,is_night,is_rain,shot_on,also_fleet,lat,lon,bonuses,vehicles(fleet_number,model_id),reviewer:profiles!reviewed_by(display_name)";

/** Къде са публичните снимки: Cloudflare R2 (ако е зададен адресът) или Supabase Storage. */
export const PHOTOS_URL = (process.env.NEXT_PUBLIC_PHOTOS_URL ?? "").replace(/\/+$/, "");
export const USE_R2 = PHOTOS_URL.startsWith("https://");
export const photosBase = USE_R2 ? PHOTOS_URL : `${supabaseUrl}/storage/v1/object/public/photos-public`;

/** Адреси на одобрените (публични) файлове. */
export const publicPhotoUrl = (id: string, file: "display" | "thumb") => `${photosBase}/${id}/${file}`;

/** Спрян ли е още спотърът за качване („infinity“ = до второ нареждане). */
export const banActive = (until: string | null | undefined) => Boolean(until) && (until === "infinity" || new Date(until as string).getTime() > Date.now());
