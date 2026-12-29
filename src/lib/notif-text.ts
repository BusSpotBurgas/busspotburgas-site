// Текст и връзка за всяко известие (камбанка + push), на BG/EN.
import { changesText, type EditChange } from "./edit-diff";

export type NotifData = {
  fleet?: string;
  photo?: string;
  author?: string;
  from?: string;
  winner?: string;
  accepted?: boolean;
  badge?: string;
  ref?: string;
  rank?: string;
  invite?: number;
  election?: number;
  count?: number;
  /** текстът на новина от админа */
  text?: string;
  /** бележка към подарък */
  note?: string;
  /** намалена и стара цена на предмет от желанията */
  price?: number;
  was?: number;
  /** брой предмети */
  items?: number;
  /** какво е поправил админът */
  changes?: EditChange[];
  /** статус на идея */
  status?: string;
  /** роля, дадена от админа */
  role?: string;
};

type L = "bg" | "en";

const RANK_BG: Record<string, string> = { rookie: "Новак", spotter: "Спотър", veteran: "Ветеран", expert: "Експерт", legend: "Легенда" };
const RANK_EN: Record<string, string> = { rookie: "Rookie", spotter: "Spotter", veteran: "Veteran", expert: "Expert", legend: "Legend" };
function badgeText(d: NotifData, l: L) {
  const r = d.ref ?? "";
  const bg: Record<string, string> = { photos: `${r} снимки`, model: `целият модел`, night: "нощна снимка", rain: "дъждовна снимка", photo_of_month: `снимка на месеца ${r}`, spotter_of_month: `спотър на месеца ${r}`, first_photo: `първа снимка на ${r}`, last_photo: `последна снимка на ${r}` };
  const en: Record<string, string> = { photos: `${r} photos`, model: "full model", night: "night photo", rain: "rain photo", photo_of_month: `photo of the month ${r}`, spotter_of_month: `spotter of the month ${r}`, first_photo: `first photo of ${r}`, last_photo: `last photo of ${r}` };
  return (l === "bg" ? bg : en)[d.badge ?? ""] ?? d.badge ?? "";
}

const T: Record<string, (d: NotifData, l: L) => string> = {
  photo_approved: (d, l) =>
    d.text
      ? l === "bg"
        ? `Снимката ти на ${d.fleet} е одобрена ✅ – но админът има бележка 💬: „${d.text}“`
        : `Your photo of ${d.fleet} is approved ✅ – but the admin left a note 💬: "${d.text}"`
      : l === "bg"
        ? `Снимката ти на ${d.fleet} е одобрена ✅`
        : `Your photo of ${d.fleet} is approved ✅`,
  photo_deleted: (d, l) => (l === "bg" ? `🗑 Админът изтри снимката ти на ${d.fleet}. Причина: ${d.text ?? "—"}` : `🗑 The admin removed your photo of ${d.fleet}. Reason: ${d.text ?? "—"}`),
  photo_restored: (d, l) => (l === "bg" ? `↩ Админът върна снимката ти на ${d.fleet}` : `↩ The admin restored your photo of ${d.fleet}`),
  photo_rejected: (d, l) => (l === "bg" ? `Снимката ти на ${d.fleet} не е одобрена` : `Your photo of ${d.fleet} was not approved`),
  appeal_new: (d, l) => (l === "bg" ? `👀 ${d.author} моли за втори поглед на снимката на ${d.fleet}: „${d.text}“` : `👀 ${d.author} asks for a second look at the photo of ${d.fleet}: "${d.text}"`),
  appeal_no: (d, l) =>
    l === "bg" ? `👀 Погледнахме пак снимката ти на ${d.fleet}, но остава неодобрена${d.text ? `: „${d.text}“` : ""}` : `👀 We looked again at your photo of ${d.fleet}, but it stays not approved${d.text ? `: "${d.text}"` : ""}`,
  photo_edited: (d, l) => {
    const what = changesText(d.changes, l);
    return (l === "bg" ? `✏️ Админът поправи снимката ти на ${d.fleet}` : `✏️ The admin corrected your photo of ${d.fleet}`) + (what ? `: ${what}` : "");
  },
  invite_received: (d, l) => (l === "bg" ? `${d.from} иска да стане ортак на ${d.fleet} 🤝` : `${d.from} wants to co-own ${d.fleet} 🤝`),
  invite_reminder: (d, l) => (l === "bg" ? `Напомняне: ${d.from} чака отговор за ${d.fleet}` : `Reminder: ${d.from} is waiting for an answer about ${d.fleet}`),
  invite_answered: (d, l) =>
    d.accepted
      ? l === "bg" ? `Вече си ортак на ${d.fleet} 🎉` : `You are now a co-owner of ${d.fleet} 🎉`
      : l === "bg" ? `Собственикът на ${d.fleet} отказа. Избери друга кола или „Нямам“.` : `The owner of ${d.fleet} declined. Pick another vehicle or "None".`,
  invite_expired: (d, l) =>
    l === "bg" ? `Няма отговор за ${d.fleet} 7 дни – поканата е отказана.` : `No answer about ${d.fleet} in 7 days – the request is declined.`,
  owner_vote: (d, l) => (l === "bg" ? `Собственикът на ${d.fleet} напусна – гласувай за нов` : `The owner of ${d.fleet} left – vote for a new one`),
  owner_elected: (d, l) => (l === "bg" ? `${d.winner} е новият собственик на ${d.fleet}` : `${d.winner} is the new owner of ${d.fleet}`),
  holder_new_photo: (d, l) => (l === "bg" ? `Нова снимка на твоя ${d.fleet} от ${d.author} 📸` : `New photo of your ${d.fleet} by ${d.author} 📸`),
  follow_photo: (d, l) => (l === "bg" ? `${d.author} качи снимка на ${d.fleet}` : `${d.author} uploaded a photo of ${d.fleet}`),
  badge: (d, l) => (l === "bg" ? `Нова значка: ${badgeText(d, l)} 🎫` : `New badge: ${badgeText(d, l)} 🎫`),
  challenge_new: (d, l) => (l === "bg" ? `🏁 Ново предизвикателство: ${d.text} (+${d.count} т.)` : `🏁 New challenge: ${d.text} (+${d.count} pts)`),
  bonus: (d, l) => (l === "bg" ? `⭐ +${d.count} бонус точки за снимката ти на ${d.fleet}!` : `⭐ +${d.count} bonus points for your photo of ${d.fleet}!`),
  rank: (d, l) => (l === "bg" ? `Нов ранг: ${RANK_BG[d.rank ?? ""] ?? d.rank} 🎉` : `New rank: ${RANK_EN[d.rank ?? ""] ?? d.rank} 🎉`),
  vehicle_scrapped: (d, l) =>
    l === "bg" ? `${d.fleet} е бракувана – избери си друга кола за титуляр` : `${d.fleet} was scrapped – pick another vehicle`,
  news: (d) => `📢 ${d.text ?? ""}`,
  // проба на админа до самия него – изглежда точно като истинската
  news_test: (d, l) => T[d.role === "message" ? "message" : "news"](d, l),
  user_pending: (d, l) => (l === "bg" ? `👤 Нов спотър чака одобрение: ${d.author} (${d.text})` : `👤 New spotter waiting for approval: ${d.author} (${d.text})`),
  account_approved: (_d, l) => (l === "bg" ? "✅ Профилът ти е одобрен! Вече имаш пълен достъп – качвай снимки и си избери титуляр." : "✅ Your profile is approved! You now have full access – upload photos and pick a holder vehicle."),
  holder_set: (d, l) =>
    l === "bg"
      ? `🛡 Админът те сложи като ${d.role === "owner" ? "собственик" : "ортак"} на ${d.fleet}`
      : `🛡 The admin made you ${d.role === "owner" ? "an owner" : "a co-owner"} of ${d.fleet}`,
  message: (d, l) => (l === "bg" ? `✉️ От админа: ${d.text ?? ""}` : `✉️ From the admin: ${d.text ?? ""}`),
  message_reply: (d, l) => (l === "bg" ? `💬 ${d.author} отговори: ${d.text ?? ""}` : `💬 ${d.author} replied: ${d.text ?? ""}`),
  idea_new: (d, l) => (l === "bg" ? `💡 Нова идея от ${d.author}: ${d.text ?? ""}` : `💡 New idea from ${d.author}: ${d.text ?? ""}`),
  idea_status: (d, l) => {
    const bg: Record<string, string> = { new: "е отново нова", planned: "е в плана ✅", done: "е направена 🎉", rejected: "няма да се прави" };
    const en: Record<string, string> = { new: "is new again", planned: "is planned ✅", done: "is done 🎉", rejected: "will not be done" };
    return l === "bg" ? `💡 Идеята ти „${d.text}“ ${bg[d.status ?? ""] ?? ""}` : `💡 Your idea "${d.text}" ${en[d.status ?? ""] ?? ""}`;
  },
  admin_pending: (d, l) => (l === "bg" ? `Ново за одобрение (${d.count ?? 1})` : `New items to approve (${d.count ?? 1})`),
  mention: (d, l) => (l === "bg" ? `💬 ${d.author} те спомена в коментар към ${d.fleet}: „${d.text ?? ""}“` : `💬 ${d.author} mentioned you in a comment on ${d.fleet}: "${d.text ?? ""}"`),
  queue_waiting: (d, l) => (l === "bg" ? `⏰ ${d.count} снимки чакат одобрение повече от 24 часа` : `⏰ ${d.count} photos have been waiting for approval for over 24 hours`),
  upload_banned: (d, l) => {
    const until = d.text && d.text !== "∞" ? new Date(d.text).toLocaleString(l === "bg" ? "bg-BG" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Sofia" }) : null;
    return l === "bg"
      ? `⛔ Админът спря качването на снимки за теб ${until ? `до ${until}` : "до второ нареждане"}. Пиши на админа, ако имаш въпроси.`
      : `⛔ The admin paused your photo uploads ${until ? `until ${until}` : "until further notice"}. Message the admin if you have questions.`;
  },
  upload_unbanned: (_d, l) => (l === "bg" ? "✅ Отново можеш да качваш снимки." : "✅ You can upload photos again."),
  request_done: (d, l) => (l === "bg" ? `📣 Заявката ти за ${d.fleet} е изпълнена – виж новата снимка!` : `📣 Your request for ${d.fleet} was fulfilled – see the new photo!`),
  request_bonus: (d, l) => (l === "bg" ? `🏅 Изпълни заявка за снимка на ${d.fleet}: +${d.count ?? 15} т.` : `🏅 You fulfilled a photo request for ${d.fleet}: +${d.count ?? 15} pts`),
  vehicle_report: (d, l) => (l === "bg" ? `⚠️ ${d.author} съобщи за грешка в данните на ${d.fleet}: „${d.text}“` : `⚠️ ${d.author} reported wrong data for ${d.fleet}: "${d.text}"`),
  vehicle_report_done: (d, l) => (l === "bg" ? `✅ Поправихме данните на ${d.fleet} – благодарим за сигнала!` : `✅ We fixed the data for ${d.fleet} – thanks!`),
  vehicle_report_no: (d, l) => (l === "bg" ? `ℹ️ Проверихме данните на ${d.fleet} – изглеждат вярни. Благодарим за сигнала!` : `ℹ️ We checked ${d.fleet} – the data looks right. Thanks!`),
  rating_ask: (d, l) => {
    const who = d.role === "holder" ? (l === "bg" ? " (титуляр)" : " (holder)") : "";
    const agreed = d.text ? (l === "bg" ? ` Титулярят (${d.text}) дава съгласие.` : ` The holder ${d.text} agrees.`) : "";
    return l === "bg" ? `👁 ${d.author}${who} иска да види кой е оценил ${d.fleet}.${agreed}` : `👁 ${d.author}${who} wants to see who rated ${d.fleet}.${agreed}`;
  },
  rating_ask_holder: (d, l) => (l === "bg" ? `👁 ${d.author} те пита може ли да види кой е оценил твоята ${d.fleet}` : `👁 ${d.author} asks to see who rated your ${d.fleet}`),
  rating_granted: (d, l) =>
    l === "bg"
      ? `👁 Вече можеш да видиш кой е оценил ${d.fleet}${d.count ? ` – за ${d.count} минути, като отвориш списъка` : ""}`
      : `👁 You can now see who rated ${d.fleet}${d.count ? ` – for ${d.count} minutes once you open the list` : ""}`,
  rating_refused: (d, l) => (l === "bg" ? `👁 Нямаш достъп до това кой е оценил ${d.fleet}` : `👁 You do not have access to who rated ${d.fleet}`),
  mate_ask: (d, l) => (l === "bg" ? `🤝 ${d.author} казва, че сте снимали ${d.fleet} заедно. Така ли е?` : `🤝 ${d.author} says you photographed ${d.fleet} together. Is that right?`),
  mate_yes: (d, l) => (l === "bg" ? `🤝 ${d.author} потвърди, че сте снимали ${d.fleet} заедно` : `🤝 ${d.author} confirmed you photographed ${d.fleet} together`),
  new_ad: (d, l) => (l === "bg" ? `🎨 Твоята кола ${d.fleet} е с нова реклама: „${d.text}“` : `🎨 Your bus ${d.fleet} has a new advert: “${d.text}”`),
  photo_of_week: (d, l) => (l === "bg" ? `🏅 Твоята снимка на ${d.fleet} е „Снимка на седмицата“ (${d.count} ${Number(d.count) === 1 ? "глас" : "гласа"})! +20 точки 🎉` : `🏅 Your photo of ${d.fleet} is the Photo of the week (${d.count} votes)! +20 points 🎉`),
  gift: (d, l) => (l === "bg" ? `🎁 ${d.author} ти подари „${d.text}“ от магазина!${d.note ? ` – „${d.note}“` : ""}` : `🎁 ${d.author} gave you “${d.text}” from the shop!${d.note ? ` – “${d.note}”` : ""}`),
  sale: (d, l) => {
    const day = d.ref ? new Date(`${d.ref}T12:00:00Z`).toLocaleDateString(l === "bg" ? "bg-BG" : "en-GB", { day: "numeric", month: "long" }) : "";
    if (l === "bg") return `🏷 Намаление -${d.count}% в магазина: ${d.text || "всички предмети"}${day ? `, до ${day}` : ""}`;
    return `🏷 ${d.count}% off in the shop: ${d.note || "everything"}${day ? `, until ${day}` : ""}`;
  },
  sale_wish: (d, l) => {
    const more = Number(d.items ?? 1) - 1;
    if (l === "bg") return `💝 Желанието ти е намалено: „${d.text}“ вече е ${d.price} вместо ${d.was} монети${more > 0 ? ` (и още ${more})` : ""}`;
    return `💝 An item you want is on sale: “${d.note}” is now ${d.price} coins instead of ${d.was}${more > 0 ? ` (and ${more} more)` : ""}`;
  },
  sale_end: (d, l) =>
    l === "bg"
      ? `⏳ Последен ден: намалението -${d.count}% в магазина свършва тази вечер. Монетите ти стигат за ${d.items} ${d.items === 1 ? "предмет" : "предмета"}`
      : `⏳ Last day: the ${d.count}% shop sale ends tonight. You have enough coins for ${d.items} ${d.items === 1 ? "item" : "items"}`,
  coins: (d, l) => {
    const n = Math.abs(Number(d.count ?? 0));
    const why = d.note ? (l === "bg" ? ` – „${d.note}“` : ` – “${d.note}”`) : "";
    const take = Number(d.count ?? 0) < 0;
    if (l === "bg") return (take ? `🪙 Админ махна ${n} ${n === 1 ? "монета" : "монети"} от магазина ти` : `🪙 Получи ${n} ${n === 1 ? "монета" : "монети"} за магазина от админ`) + why;
    return (take ? `🪙 An admin removed ${n} of your shop coins` : `🪙 An admin gave you ${n} shop coins`) + why;
  },
  daily_week: (d, l) => (l === "bg" ? `🔥 ${d.count} дни подред в сайта! Бонус +10 точки 🎁` : `🔥 ${d.count} days in a row! Bonus +10 points 🎁`),
  top_month: (d, l) =>
    l === "bg"
      ? `🏆 Ти си ${({ "1": "1-ви", "2": "2-ри", "3": "3-ти" } as Record<string, string>)[d.rank ?? ""] ?? d.rank} спотър на ${d.text}! Подарък: ${d.rank === "1" ? "👑 корона" : d.rank === "2" ? "🥈 сребро" : "🥉 бронз"}, рамка на снимката и +${d.count} точки 🎁`
      : `🏆 You are the #${d.rank} spotter of ${d.text}! Gift: crown, avatar frame and +${d.count} points 🎁`,
  chronicle_new: (d, l) => (l === "bg" ? `📜 ${d.author} добави в хрониката на ${d.fleet}: „${d.text ?? ""}“ – чака одобрение` : `📜 ${d.author} added to the chronicle of ${d.fleet}: "${d.text ?? ""}" – needs approval`),
  chronicle_ok: (d, l) => (l === "bg" ? `📜 Записът ти в хрониката на ${d.fleet} е одобрен ✅` : `📜 Your chronicle entry for ${d.fleet} was approved ✅`),
  chronicle_no: (d, l) => (l === "bg" ? `📜 Записът ти в хрониката на ${d.fleet} не е одобрен: „${d.text ?? ""}“` : `📜 Your chronicle entry for ${d.fleet} was not approved: "${d.text ?? ""}"`),
  task_new: (d, l) => (l === "bg" ? `🗂 ${d.author} ти даде задача: „${d.text ?? ""}“` : `🗂 ${d.author} gave you a task: "${d.text ?? ""}"`),
  task_update: (d, l) => {
    if (d.status === "done") return l === "bg" ? `✅ ${d.author} завърши задачата „${d.text ?? ""}“` : `✅ ${d.author} finished the task "${d.text ?? ""}"`;
    return l === "bg" ? `🗂 ${d.author} обнови задачата „${d.text ?? ""}“ (${d.count ?? 0}%)` : `🗂 ${d.author} updated the task "${d.text ?? ""}" (${d.count ?? 0}%)`;
  },
};

export function notifText(type: string, data: NotifData, lang: L): string {
  return T[type]?.(data, lang) ?? (lang === "bg" ? "Ново известие" : "New notification");
}

export function notifHref(type: string, data: NotifData, lang: L): string {
  if (type === "admin_pending" || type === "queue_waiting" || type === "appeal_new") return `/${lang}/admin/queue`;
  if (type === "upload_banned") return `/${lang}/messages`;
  if (type === "upload_unbanned") return `/${lang}/upload`;
  if (type === "idea_new") return `/${lang}/admin/ideas`;
  if (type === "task_new" || type === "task_update") return `/${lang}/admin/tasks`;
  if (type === "chronicle_new") return `/${lang}/admin/chronicle`;
  if (type === "top_month" || type === "daily_week") return `/${lang}/me`;
  if (type === "gift" || type === "coins" || type.startsWith("sale")) return `/${lang}/shop`;
  if (type === "rating_ask") return `/${lang}/admin/ratings`;
  if (type.startsWith("rating_")) return `/${lang}/bus/${data.fleet}#ratings`;
  if (type === "vehicle_report") return `/${lang}/admin/vehicle-reports`;
  if (type === "message") return `/${lang}/messages`;
  if (type === "message_reply") return data.ref ? `/${lang}/admin/messages/${data.ref}` : `/${lang}/admin/messages`;
  if (type === "user_pending") return `/${lang}/admin/users`;
  if (type === "account_approved") return `/${lang}/settings/holders`;
  if (type === "idea_status") return `/${lang}/ideas`;
  if (type === "challenge_new") return `/${lang}/challenges`;
  if (type === "badge" || type === "rank") return `/${lang}/me`;
  if (type.startsWith("invite") || type.startsWith("owner_")) return `/${lang}/me#holders-activity`;
  if (type === "vehicle_scrapped") return `/${lang}/settings/holders`;
  if (type === "photo_rejected" || type === "appeal_no" || type === "photo_deleted" || (type === "photo_restored" && !data.photo)) return `/${lang}/me/photos`;
  if (type === "mate_ask" && data.photo) return `/${lang}/photo/${data.photo}#mates`;
  if (data.photo) return `/${lang}/photo/${data.photo}`;
  if (data.fleet) return `/${lang}/bus/${data.fleet}`;
  return `/${lang}/notifications`;
}
