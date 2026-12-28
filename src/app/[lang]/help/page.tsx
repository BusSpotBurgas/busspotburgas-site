import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "@/lib/i18n";

type Section = { icon: string; title: string; steps: string[]; link?: { href: string; label: string } };

const HELP: Record<"bg" | "en", Section[]> = {
  bg: [
    {
      icon: "👋",
      title: "Първи стъпки",
      steps: [
        "Без профил виждаш автопарка и снимките.",
        "Натисни „Регистрация“. Въведи имейл и парола и потвърди имейла от писмото, което идва.",
        "След първия вход си избираш име на спотър и (ако искаш) титуляр – колата, която е „твоя“.",
      ],
      link: { href: "/register", label: "Създай профил" },
    },
    {
      icon: "📸",
      title: "Качване на снимка",
      steps: [
        "Отвори „Качи“ (или синия бутон 📷 на страницата на колата).",
        "Избери снимката от телефона/компютъра, после номера на колата (пишеш цифрите, излиза списък).",
        "Избери вида: Отвън, Отвътре, Кабина и детайли, В депото. „Нощна“ и „дъждовна“ ги отбелязва админът.",
        "Напиши линията, после избери „На спирка“ или „Не е на спирка“ и посочи спирката или улицата от списъка. Така снимката излиза на картата.",
        "Админът я преглежда. Ще получиш известие, когато е одобрена (или защо не е).",
      ],
      link: { href: "/upload", label: "Качи снимка" },
    },
    {
      icon: "⭐",
      title: "Точки и рангове",
      steps: [
        "+10 за всяка одобрена снимка, +20 ако е първата снимка на тази кола, +15 за спряна или нова кола (без пътници).",
        "+5 за видео, +2 за оценка на кола, +1 за одобрен коментар, +50 за снимка на месеца.",
        "Предизвикателствата и мисията на деня дават точки само ако при качване отметнеш „🎯 Участвай“.",
        "+1 за всеки ден, в който влезеш в сайта, и +10 на всеки 7 поредни дни. +15 за изпълнена заявка за снимка, +25 за 🌟 Специален кадър.",
        "Рангове: Новак → Спотър (150) → Ветеран (600) → Експерт (2000) → Легенда (5000).",
      ],
      link: { href: "/rankings", label: "Класации" },
    },
    {
      icon: "🛍",
      title: "Магазин и монети",
      steps: [
        "Всяка спечелена точка е и монета 🪙. Монети = спечелени точки − похарчени. Като харчиш, рангът и класациите НЕ падат.",
        "В магазина купуваш рамка за профилната снимка, цвят на името, ефект на корицата, титла под името и значка до него.",
        "Мини с мишката (или докосни) предмет – пробваш го веднага. Оранжевото копче с цената → „Купи и сложи“. Купеното е твое завинаги.",
        "Можеш да имаш по едно сложено от всеки вид и да го сменяш безплатно, когато искаш. Вижда се навсякъде в сайта.",
        "Има и заслужени титли, които не се купуват – отключват се сами (напр. 10 нощни снимки → „🌙 Нощен ловец“).",
        "В магазина има копче „❓ Как работи магазинът?“ с цялото обяснение и таблица откъде идват точките.",
      ],
      link: { href: "/shop", label: "Към магазина" },
    },
    {
      icon: "🚌",
      title: "Автопарк и колите",
      steps: [
        "„Автопарк“ показва всички коли по модели. Цъкни кола, за да видиш снимките, титулярите и оценките.",
        "„Липсващи“ – активните коли без нито една снимка. Първата снимка на такава кола носи +20.",
        "„Карта на снимките“ – къде са снимани колите, по спирки.",
      ],
      link: { href: "/fleet", label: "Автопарк" },
    },
    {
      icon: "🤝",
      title: "Титуляр и ортаци",
      steps: [
        "В „Настройки → Титуляр“ избираш своята кола.",
        "Ако колата вече има собственик, той получава покана да станеш ортак. Има 7 дни да отговори.",
        "Когато някой качи снимка на твоята кола, получаваш известие.",
        "В „Спотъри“ виждаш всички спотъри и техните титуляри.",
      ],
      link: { href: "/settings/holders", label: "Титуляр" },
    },
    {
      icon: "🪧",
      title: "Табели",
      steps: [
        "Виж как изглежда предната, страничната и задната табела за всяка линия.",
        "„Пулт на шофьора“ – смени линията с бутоните, както в автобуса.",
        "„Моя табела“ – напиши свой текст и цвят. Изтегли я като картинка или видео за TikTok.",
        "„Познай линията“ – игра: виждаш половин табела и познаваш коя е линията.",
      ],
      link: { href: "/signs", label: "Табели" },
    },
    {
      icon: "🔔",
      title: "Известия",
      steps: [
        "Камбанката горе показва новите известия.",
        "За известия на телефона: „Настройки“ → разреши push известия. Админът може да прати новина до всички или съобщение лично до теб.",
      ],
      link: { href: "/settings", label: "Настройки" },
    },
    {
      icon: "🎮",
      title: "Игри",
      steps: [
        "„Кой модел е това?“ – виждаш част от снимка и познаваш модела.",
        "„Отгатни номера“ – снимката се изяснява бавно; колкото по-бързо познаеш номера, толкова повече точки.",
        "„Дуел на снимки“ – избираш по-хубавата от две снимки. Всяка седмица има класиране.",
      ],
      link: { href: "/games", label: "Игри" },
    },
    {
      icon: "📲",
      title: "Приложение и тъмен режим",
      steps: [
        "Долу на страницата натисни „📲 Инсталирай приложението“ – сайтът се отваря като приложение с икона.",
        "На iPhone: в Safari „Сподели“ → „Добави към началния екран“.",
        "Бутонът 🌙 горе включва тъмен режим за нощно спотване.",
        "В „Профил“ има ⭐ Любими коли и бутон „Сподели профила“ – картинка за Instagram/TikTok.",
      ],
    },
    {
      icon: "💡",
      title: "Идеи и помощ",
      steps: [
        "Имаш идея за сайта? Напиши я в „Идеи“ – админите я виждат веднага и ти отговарят.",
        "Проблем? Пиши на админа от „Контакт с админа“ долу на страницата.",
      ],
      link: { href: "/ideas", label: "Идеи" },
    },
  ],
  en: [
    {
      icon: "👋",
      title: "Getting started",
      steps: [
        "Without an account you can see the fleet and the photos.",
        "Press “Sign up”. Enter email and password and confirm the email from the letter you get.",
        "After the first sign-in you pick a spotter name and (if you want) a holder vehicle – the bus that is “yours”.",
      ],
      link: { href: "/register", label: "Create account" },
    },
    {
      icon: "📸",
      title: "Uploading a photo",
      steps: [
        "Open “Upload” (or the blue 📷 button on a vehicle page).",
        "Pick the photo, then the fleet number (type the digits, a list appears).",
        "Choose the kind: exterior, interior, cab, depot. An admin marks night and rain photos.",
        "Write the line, then choose “At a stop” or “Not at a stop” and pick the stop or street from the list. Then the photo shows on the map.",
        "The admin reviews it. You get a notification when it is approved (or why not).",
      ],
      link: { href: "/upload", label: "Upload" },
    },
    {
      icon: "⭐",
      title: "Points and ranks",
      steps: [
        "+10 per approved photo, +20 if it is the first photo of that vehicle, +15 for a stopped or brand-new vehicle (no passengers).",
        "+5 per video, +2 per vehicle rating, +1 per approved comment, +50 for photo of the month.",
        "Challenges and the daily mission give points only if you tick “🎯 Join” when uploading.",
        "+1 for every day you visit, +10 every 7 days in a row, +15 per fulfilled photo request, +25 per 🌟 special shot.",
        "Ranks: Rookie → Spotter (150) → Veteran (600) → Expert (2000) → Legend (5000).",
      ],
      link: { href: "/rankings", label: "Rankings" },
    },
    {
      icon: "🛍",
      title: "Shop and coins",
      steps: [
        "Every point you earn is also a coin 🪙. Coins = earned points − spent. Spending does NOT lower your rank.",
        "Buy an avatar frame, name colour, cover effect, a title under your name and a badge next to it.",
        "Hover or tap an item to try it on. The orange price button → “Buy and equip”. It is yours forever.",
        "One item per slot, swap any time for free. Equipped items show everywhere on the site.",
        "Some titles cannot be bought – they unlock by what you do.",
        "The shop has a “❓ How does the shop work?” button with the full guide.",
      ],
      link: { href: "/shop", label: "Open the shop" },
    },
    {
      icon: "🚌",
      title: "Fleet and vehicles",
      steps: [
        "“Fleet” shows every vehicle by model. Click one to see its photos, holders and ratings.",
        "“Missing” – active vehicles with no photo yet. The first photo of one gives +20.",
        "“Photo map” – where the vehicles were photographed, by stop.",
      ],
      link: { href: "/fleet", label: "Fleet" },
    },
    {
      icon: "🤝",
      title: "Holder and co-owners",
      steps: [
        "In “Settings → Holder” you choose your vehicle.",
        "If it already has an owner, they get a request to accept you as co-owner. They have 7 days to answer.",
        "When someone uploads a photo of your vehicle, you get a notification.",
        "In “Spotters” you see all spotters and their holder vehicles.",
      ],
      link: { href: "/settings/holders", label: "Holder" },
    },
    {
      icon: "🪧",
      title: "Signs",
      steps: [
        "See the front, side and rear sign of every line.",
        "“Driver's console” – change the line with the buttons, like in the bus.",
        "“My sign” – your own text and colour. Download it as a picture or a TikTok video.",
        "“Guess the line” – a game: half a sign, which line is it?",
      ],
      link: { href: "/signs", label: "Signs" },
    },
    {
      icon: "🔔",
      title: "Notifications",
      steps: [
        "The bell at the top shows new notifications.",
        "For phone notifications: “Settings” → allow push. The admin can send news to everyone or a personal message to you.",
      ],
      link: { href: "/settings", label: "Settings" },
    },
    {
      icon: "🎮",
      title: "Games",
      steps: [
        "“Which model is it?” – see part of a photo and guess the model.",
        "“Guess the number” – the photo slowly gets sharper; the faster you guess, the more points.",
        "“Photo duel” – pick the better of two photos. There is a weekly ranking.",
      ],
      link: { href: "/games", label: "Games" },
    },
    {
      icon: "📲",
      title: "App and dark mode",
      steps: [
        "At the bottom of the page press “📲 Install the app” – the site opens like an app with an icon.",
        "On iPhone: in Safari “Share” → “Add to Home Screen”.",
        "The 🌙 button at the top turns on dark mode for night spotting.",
        "Your “Profile” has ⭐ Favourite vehicles and a “Share profile” button – a picture for Instagram/TikTok.",
      ],
    },
    {
      icon: "💡",
      title: "Ideas and help",
      steps: [
        "Have an idea for the site? Write it in “Ideas” – the admins see it right away and answer you.",
        "A problem? Write to the admin with “Contact the admin” at the bottom of the page.",
      ],
      link: { href: "/ideas", label: "Ideas" },
    },
  ],
};

export async function generateMetadata({ params }: PageProps<"/[lang]/help">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).help.title };
}

/** Как се ползва сайтът – кратки стъпки по раздели. */
export default async function HelpPage({ params }: PageProps<"/[lang]/help">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  const sections = HELP[lang];
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{t.help.title}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t.help.lead}</p>
      <nav className="mt-6 flex flex-wrap gap-2">
        {sections.map((s, i) => (
          <a key={i} href={`#s${i}`} className="inline-flex min-h-10 items-center rounded-full bg-sand px-3.5 text-sm font-semibold hover:bg-sand/70">
            {s.icon} {s.title}
          </a>
        ))}
      </nav>
      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
        {sections.map((s, i) => (
          <section key={i} id={`s${i}`} className="min-w-0 scroll-mt-24 rounded-card border border-line bg-surface p-5 shadow-card">
            <h2 className="font-display text-xl font-bold">
              {s.icon} {s.title}
            </h2>
            <ol className="mt-4 space-y-2.5 text-[15px] leading-relaxed">
              {s.steps.map((x, j) => (
                <li key={j} className="flex gap-3">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sea-100 text-xs font-bold text-sea-600" aria-hidden="true">
                    {j + 1}
                  </span>
                  <span className="min-w-0">{x}</span>
                </li>
              ))}
            </ol>
            {s.link && (
              <Link href={`/${lang}${s.link.href}`} className="mt-3 inline-block text-sm font-semibold text-sea-600 hover:underline">
                {s.link.label} →
              </Link>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
