import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/updates">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "What's new" : "Какво ново" };
}

type Item = { icon: string; bg: string; en: string; textBg: string; textEn: string; img?: string; href?: string };
type Release = { date: string; titleBg: string; titleEn: string; items: Item[] };

// Най-новото обновяване е първо. За ново: добави отгоре.
const RELEASES: Release[] = [
  {
    date: "16.12.2026",
    titleBg: "Ново качване на снимки и участие в предизвикателства",
    titleEn: "New photo upload and joining challenges",
    items: [
      {
        icon: "📸",
        bg: "По-красиво качване",
        en: "Nicer upload",
        textBg: "Стъпките вече са с икони 📷 → 🚌 → 🛣 → 📝, а горе винаги виждаш малка снимка с номера, линията и рекламата, които си избрал. Накрая има конфети и копче „Сподели“.",
        textEn: "The steps now have icons and you always see a small preview with the bus, line and advert. At the end: confetti and a Share button.",
        href: "/upload",
      },
      {
        icon: "🚌",
        bg: "Умен избор на кола",
        en: "Smart bus picker",
        textBg: "Колите са със знаци: ⭐ твой титуляр, 📣 някой иска снимка (+15), 🆕 още няма снимка (+20). Най-интересните са най-отгоре.",
        textEn: "Buses show badges: your holder, someone wants a photo (+15), no photo yet (+20). The best ones are on top.",
      },
      {
        icon: "🎯",
        bg: "Участвай в предизвикателство при качване",
        en: "Join a challenge while uploading",
        textBg: "В последната стъпка избираш в кое предизвикателство участва снимката, а сайтът веднага казва дали тя отговаря на условието. Важно: точките за предизвикателство вече се дават само ако отбележиш, че участваш!",
        textEn: "In the last step you choose which challenge the photo joins and the site tells you if it matches. Challenge points are now given only if you join.",
        href: "/challenges",
      },
      {
        icon: "💰",
        bg: "Виждаш точките предварително",
        en: "See your points before sending",
        textBg: "Преди да изпратиш, пише колко точки можеш да вземеш: +10 за снимката, +20 за първа снимка на колата, +15 за заявка и точките от предизвикателствата.",
        textEn: "Before sending you see how many points you can earn.",
      },
    ],
  },
  {
    date: "15.12.2026",
    titleBg: "Онлайн статус, хроника на колите, стикери с QR код и подаръци за топ спотърите",
    titleEn: "Online status, bus chronicle, QR stickers and gifts for top spotters",
    items: [
      {
        icon: "🎁",
        bg: "Подаръци за топ 3 спотъри на месеца",
        en: "Gifts for the monthly top 3",
        textBg: "Тримата с най-много одобрени снимки за миналия месец получават 👑 корона до името, златна, сребърна или бронзова рамка около профилната снимка, място на почетната стълбичка на началната страница и бонус точки: +100, +60 и +30. Точките идват сами на всяко 1-во число.",
        textEn: "The three spotters with the most approved photos last month get a crown, a gold, silver or bronze avatar frame, a place on the home page podium and +100 / +60 / +30 points on the 1st of each month.",
        img: "/updates/podium.jpg",
      },
      {
        icon: "🏷",
        bg: "Стикер с QR код за печат",
        en: "Printable QR sticker",
        textBg: "Направи си стикер по свой вкус: 6 цвята, 4 размера (5 см до 14 см), твой надпис и цял лист A4 за печат. Ако напишеш номер на кола, QR кодът води направо до нейната страница. Разлепи го и покажи сайта на повече хора!",
        textEn: "Make your own sticker: 6 colours, 4 sizes, your own text and a full A4 sheet. With a bus number the QR code opens that bus page.",
        img: "/updates/sticker.jpg",
        href: "/sticker",
      },
      {
        icon: "📜",
        bg: "Хроника на колата",
        en: "Bus chronicle",
        textBg: "На страницата на всяка кола има хроника: катастрофи, ремонти, боядисване, реклами, смяна на линия или гараж. Пишат титулярите на колата, а админ одобрява записа. Може да се добави и връзка за потвърждение (новина, пост).",
        textEn: "Every bus page has a chronicle: accidents, repairs, repaints, adverts, line or depot changes. Holders write it, an admin approves it, and a confirmation link can be added.",
      },
      {
        icon: "📢",
        bg: "Рекламата при качване е задължителна",
        en: "Advert is now required when uploading",
        textBg: "При качване трябва да напишеш рекламата на колата или да натиснеш квадратчето „🚫 Без реклама“. Старите снимки без реклама вече са отбелязани „Без реклама“.",
        textEn: "When uploading, write the bus advert or tick “No advert”. Older photos without an advert are now marked “No advert”.",
      },
      {
        icon: "🟢",
        bg: "Онлайн статус",
        en: "Online status",
        textBg: "В профила и в списъка със спотъри се вижда кой е „🟢 На линия“ и кога е видян за последно. Работи само, без копчета.",
        textEn: "Profiles and the spotter list show who is online and when they were last seen. It works automatically.",
        href: "/spotters",
      },
      {
        icon: "🖼",
        bg: "Корицата е в профила",
        en: "Cover photo inside the profile",
        textBg: "Снимката-корица вече стои в синьото поле на профила. Ако няма избрана корица, остава синьото поле с автобуса.",
        textEn: "The cover photo now fills the blue profile banner; without one the blue banner with the bus stays.",
        img: "/updates/cover.jpg",
      },
      {
        icon: "☰",
        bg: "Менюто на телефона се побира",
        en: "Phone menu fits",
        textBg: "Бутонът за менюто вече не излиза от екрана, а всички надписи са на един ред. Тъмният режим и езикът са най-долу в менюто.",
        textEn: "The menu button no longer goes off screen and every label fits on one line.",
        img: "/updates/menu.jpg",
      },
    ],
  },
];

export default async function UpdatesPage({ params }: PageProps<"/[lang]/updates">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const bg = lang !== "en";
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8">
      <div>
        <h1 className="font-display text-3xl font-extrabold">✨ {bg ? "Какво ново" : "What's new"}</h1>
        <p className="mt-1 text-muted">{bg ? "Какво се промени в сайта при всяко обновяване." : "What changed on the site in each update."}</p>
      </div>
      {RELEASES.map((r) => (
        <section key={r.date} className="space-y-4">
          <div className="rounded-card bg-gradient-to-r from-sea-500 to-sea-700 p-5 text-white shadow-card">
            <p className="text-sm font-semibold opacity-80">🗓 {r.date}</p>
            <h2 className="font-display text-xl font-extrabold">{bg ? r.titleBg : r.titleEn}</h2>
          </div>
          <ul className="space-y-4">
            {r.items.map((it) => (
              <li key={it.bg} className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
                <div className="p-5">
                  <h3 className="font-display text-lg font-bold">
                    {it.icon} {bg ? it.bg : it.en}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed">{bg ? it.textBg : it.textEn}</p>
                  {it.href && (
                    <Link href={`/${lang}${it.href}`} className="mt-2 inline-block text-sm font-semibold text-sea-600 hover:underline">
                      {bg ? "Виж →" : "Open →"}
                    </Link>
                  )}
                </div>
                {it.img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.img} alt="" loading="lazy" className="mx-auto block max-h-[28rem] w-auto max-w-full border-t border-line bg-canvas object-contain" />
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
