// Обяснение „Как работи магазинът“ – едно и също в магазина и в „Как се ползва“.

export type GuideBlock = { icon: string; title: string; lines: string[] };

export const EARN: Record<"bg" | "en", { what: string; pts: string }[]> = {
  bg: [
    { what: "Одобрена снимка", pts: "+10" },
    { what: "Първата снимка на кола (никой не я е снимал)", pts: "+20" },
    { what: "Снимка на спряна или нова кола", pts: "+15" },
    { what: "Изпълнена заявка за снимка", pts: "+15" },
    { what: "Бонуси от админа (изгрев, сняг, детайл, ново…)", pts: "+5 до +15" },
    { what: "🎞 Стара снимка от личния архив (по преценка на админ)", pts: "+15" },
    { what: "🌟 Специален кадър", pts: "+25" },
    { what: "Предизвикателство или мисия на деня (само ако отметнеш „Участвай“)", pts: "по условието" },
    { what: "Всеки ден, в който влезеш в сайта", pts: "+1" },
    { what: "7 поредни дни в сайта", pts: "+10" },
    { what: "4 поредни седмици със снимка", pts: "+15" },
    { what: "Видео (YouTube/TikTok)", pts: "+5" },
    { what: "Оценка на кола", pts: "+2" },
    { what: "Одобрен коментар", pts: "+1" },
    { what: "Снимка на месеца", pts: "+50" },
    { what: "Топ 3 спотъри на месеца", pts: "+100 / +60 / +30" },
  ],
  en: [
    { what: "Approved photo", pts: "+10" },
    { what: "First photo of a bus", pts: "+20" },
    { what: "Photo of a parked or new bus", pts: "+15" },
    { what: "Fulfilled photo request", pts: "+15" },
    { what: "Admin bonuses (sunrise, snow, detail, new…)", pts: "+5 to +15" },
    { what: "🎞 Old photo from your archive (an admin decides)", pts: "+15" },
    { what: "🌟 Special shot", pts: "+25" },
    { what: "Challenge or daily mission (only if you tick “Join”)", pts: "as stated" },
    { what: "Every day you visit the site", pts: "+1" },
    { what: "7 days in a row", pts: "+10" },
    { what: "4 weeks in a row with a photo", pts: "+15" },
    { what: "Video (YouTube/TikTok)", pts: "+5" },
    { what: "Bus rating", pts: "+2" },
    { what: "Approved comment", pts: "+1" },
    { what: "Photo of the month", pts: "+50" },
    { what: "Top 3 spotters of the month", pts: "+100 / +60 / +30" },
  ],
};

export const GUIDE: Record<"bg" | "en", GuideBlock[]> = {
  bg: [
    {
      icon: "🪙",
      title: "Какво са монетите?",
      lines: [
        "Всяка точка, която спечелиш, е и монета за магазина.",
        "Монети = всички спечелени точки − похарчените в магазина.",
        "Когато харчиш, рангът ти и мястото в класациите НЕ падат – те броят всички спечелени точки.",
      ],
    },
    {
      icon: "🛒",
      title: "Как се купува?",
      lines: [
        "Избери раздел: Рамки, Име, Корица, Титли или Значки.",
        "Мини с мишката или докосни предмет – пробваш го веднага в профила си вляво (горе на телефона).",
        "Натисни оранжевото копче с цената → „Купи и сложи“. Предметът е твой завинаги и се слага сам.",
        "Ако монетите не стигат, на копчето пише колко липсват.",
      ],
    },
    {
      icon: "👕",
      title: "Сложи, свали, смени",
      lines: [
        "На всяко място можеш да имаш по едно сложено: 1 рамка, 1 цвят на името, 1 корица, 1 титла, 1 значка.",
        "Купеното не се губи – натисни „Сложи“ на друг предмет или „Свали сложеното“ и смени когато искаш, безплатно.",
        "Сложеното се вижда навсякъде: в профила, списъка със спотъри, класациите, коментарите и под снимките ти.",
      ],
    },
    {
      icon: "🏅",
      title: "Заслужени титли",
      lines: [
        "В раздел „Титли“ има и титли, които не се купуват – отключваш ги с това, което правиш (напр. 10 нощни снимки → „🌙 Нощен ловец“).",
        "Под всяка има лента с напредъка. Щом се отключи, натисни я, за да я сложиш – безплатно е.",
      ],
    },
    {
      icon: "💝",
      title: "Желания, кодове и намаления",
      lines: [
        "Натисни „♡ Искам го“ под предмет и другите ще знаят какво да ти подарят. Можеш да имаш до 10 желания.",
        "Щом нещо от желанията ти бъде намалено, получаваш известие и имейл.",
        "Ако имаш код за награда, въведи го горе в магазина. Всеки код важи веднъж на човек.",
        "При намаление на предмета се виждат старата и новата цена.",
      ],
    },
    {
      icon: "🎄",
      title: "Сезонни предмети",
      lines: [
        "Някои неща се продават само за кратко (напр. коледните до 10 януари). Пише „до …“ на картата.",
        "Ако ги купиш, остават твои и след като спрат да се продават.",
      ],
    },
    {
      icon: "💎",
      title: "Рядкост",
      lines: ["Обикновен → Рядък → Епичен → Легендарен. Колкото по-рядък, толкова по-скъп и по-ефектен (движещи се рамки, блестящо име…)."],
    },
  ],
  en: [
    { icon: "🪙", title: "What are coins?", lines: ["Every point you earn is also a coin.", "Coins = all earned points − what you spent in the shop.", "Spending does NOT lower your rank or leaderboard place."] },
    { icon: "🛒", title: "How to buy", lines: ["Pick a tab: Frames, Name, Cover, Titles or Badges.", "Hover or tap an item to try it on your profile.", "Press the orange price button → “Buy and equip”. It is yours forever."] },
    { icon: "👕", title: "Equip and swap", lines: ["One item per slot: frame, name, cover, title, badge.", "Swap any time for free – bought items are never lost.", "Equipped items show everywhere on the site."] },
    { icon: "🏅", title: "Earned titles", lines: ["Some titles cannot be bought – you unlock them by what you do.", "Each shows a progress bar; tap it to equip when unlocked."] },
    { icon: "💝", title: "Wishes, codes and sales", lines: ["Tap “♡ I want it” under an item so others know what to gift you. Up to 10 wishes.", "When an item you want goes on sale, you get a notification and an email.", "Got a reward code? Enter it at the top of the shop. Each code works once per person.", "During a sale you see the old and the new price."] },
    { icon: "🎄", title: "Seasonal items", lines: ["Some items are on sale only for a short time. Once bought, they stay yours."] },
    { icon: "💎", title: "Rarity", lines: ["Common → Rare → Epic → Legendary. Rarer items cost more and look fancier."] },
  ],
};
