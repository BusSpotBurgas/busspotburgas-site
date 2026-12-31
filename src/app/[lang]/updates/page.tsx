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
    date: "31.12.2026",
    titleBg: "🎆 Сайтът посреща 2027",
    titleEn: "🎆 The site welcomes 2027",
    items: [
      {
        icon: "🎆",
        bg: "Новогодишна украса до 3 януари",
        en: "New Year decorations until 3 January",
        textBg: "Фойерверки над залива, златни лампички и конфети. Бъди на началната страница в полунощ. Ако украсата ти пречи, спри я от копчето 🎄 или най-долу на страницата.",
        textEn: "Fireworks over the bay, golden lights and confetti. Be on the home page at midnight. If it bothers you, turn it off with the 🎄 button or at the bottom of the page.",
        href: "/",
      },
    ],
  },
  {
    date: "29.12.2026",
    titleBg: "🎞 Старите снимки са добре дошли",
    titleEn: "🎞 Old photos are welcome",
    items: [
      {
        icon: "🎞",
        bg: "+15 за стара снимка",
        en: "+15 for an old photo",
        textBg: "Имаш автобуси, снимани преди години? Качи ги с истинската дата. Ако админ отбележи снимката като стара, получаваш още 15 точки.",
        textEn: "Got bus photos from years ago? Upload them with the real date. If an admin marks one as old, you get 15 extra points.",
        href: "/upload",
      },
      {
        icon: "📜",
        bg: "Титли за старите спотъри",
        en: "Titles for long-time spotters",
        textBg: "Пет нови в магазина, например „🚍 От времето на Икарусите“. Още две се печелят само със стари снимки: „🎞 Архивар“ и „🧭 Свидетел на старата мрежа“.",
        textEn: "Five new ones in the shop, such as “🚍 From the Ikarus days”. Two more can only be earned with old photos: “🎞 Archivist” and “🧭 Witness of the old network”.",
        href: "/shop",
      },
    ],
  },
  {
    date: "29.12.2026",
    titleBg: "🏷 Намаленията вече не се изпускат",
    titleEn: "🏷 Never miss a sale",
    items: [
      {
        icon: "🏷",
        bg: "Известие и имейл при намаление",
        en: "A notification and email for sales",
        textBg: "Когато в магазина започне намаление, получаваш известие и имейл с новите цени. Имейлите се спират от Настройки → Имейли.",
        textEn: "When a shop sale starts you get a notification and an email with the new prices. Turn the emails off in Settings → Emails.",
        href: "/shop",
      },
      {
        icon: "💝",
        bg: "Желанието ти е намалено",
        en: "An item you want is on sale",
        textBg: "Ако намаленият предмет е в желанията ти, съобщението е лично: кой е предметът и колко струва сега. Желания слагаш с „♡ Искам го“ в магазина.",
        textEn: "If the item is on your wish list, the message is personal: which item it is and what it costs now. Tap “♡” in the shop to add wishes.",
        href: "/shop",
      },
      {
        icon: "⏳",
        bg: "Последен ден на намалението",
        en: "Last day of a sale",
        textBg: "Напомняме ти в последния ден, но само ако монетите ти стигат за нещо намалено, което още нямаш.",
        textEn: "We remind you on the last day, but only if you have enough coins for a discounted item you do not own yet.",
        href: "/shop",
      },
    ],
  },
  {
    date: "28.12.2026",
    titleBg: "🚏 На спирка или на булевард",
    titleEn: "🚏 At a stop or on a boulevard",
    items: [
      {
        icon: "🚏",
        bg: "Къде снима автобуса?",
        en: "Where was the bus?",
        textBg: "При качване отбелязваш дали автобусът е на спирка. Ако е – избираш от спирките на линията. Ако не е – от улиците и булевардите, по които минава.",
        textEn: "When uploading you mark whether the bus is at a stop. If it is, pick one of the line's stops. If not, pick one of the streets and boulevards it drives along.",
        href: "/upload",
      },
      {
        icon: "🎆",
        bg: "Първа снимка на 2027",
        en: "First photo of 2027",
        textBg: "Който пръв качи снимка, направена след полунощ на 1 януари, получава значка завинаги. Има значка и за последната снимка на 2026: печели най-късно направената, качена до 3 януари.",
        textEn: "Whoever first uploads a photo taken after midnight on 1 January gets a badge for good. There is one for the last photo of 2026 too: the latest one taken wins, if uploaded by 3 January.",
        href: "/upload",
      },
      {
        icon: "✏️",
        bg: "Какво точно е поправено",
        en: "What exactly was corrected",
        textBg: "Когато админ поправи снимката ти, известието вече казва какво е сменил, например „линия 3 → 15“.",
        textEn: "When an admin corrects your photo, the notification now says what changed, for example “line 3 → 15”.",
      },
      {
        icon: "💝",
        bg: "Списък с желания",
        en: "Wish list",
        textBg: "Натисни „♡ Искам го“ под предмет в магазина и другите ще знаят какво да ти подарят. В раздел „Желания“ виждаш и какво искат останалите.",
        textEn: "Tap “♡ I want it” under a shop item and others will know what to gift you. The “Wishes” tab also shows what everyone else wants.",
        href: "/shop",
      },
      {
        icon: "👁",
        bg: "Колко души са видели снимката",
        en: "How many people saw your photo",
        textBg: "Под своя одобрена снимка и в „Моите снимки“ виждаш колко души са я отворили. Числото го виждаш само ти.",
        textEn: "Under your approved photo and in “My photos” you see how many people opened it. Only you see the number.",
        href: "/me/photos",
      },
      {
        icon: "📌",
        bg: "Любими в менюто",
        en: "Favourites in the menu",
        textBg: "Отвори менюто и натисни „Избери любими“. До 4 раздела стоят най-отгоре на това устройство.",
        textEn: "Open the menu and tap “Pick favourites”. Up to 4 sections stay at the top on this device.",
      },
      {
        icon: "🎟",
        bg: "Кодове за награда и намаления",
        en: "Reward codes and sales",
        textBg: "Видиш ли код от нас, въведи го в магазина и взимаш монети. А когато има намаление, старата цена е зачеркната до новата.",
        textEn: "When you see a code from us, enter it in the shop to get coins. And during a sale the old price is crossed out next to the new one.",
        href: "/shop",
      },
    ],
  },
  {
    date: "25.12.2026",
    titleBg: "✂️ Изправяне на снимки, чернова и число върху иконата",
    titleEn: "✂️ Straighten photos, drafts and a number on the icon",
    items: [
      {
        icon: "✂️",
        bg: "Изправи и изрежи",
        en: "Straighten and crop",
        textBg: "При качване можеш да изправиш крива снимка, да я завъртиш и да махнеш излишното отстрани. Замазаните лица остават на мястото си.",
        textEn: "When uploading you can straighten a tilted photo, rotate it and cut away what you don't need. Blurred faces stay in place.",
        href: "/upload",
      },
      {
        icon: "📝",
        bg: "Чернова при качване",
        en: "Upload drafts",
        textBg: "Ако излезеш по средата, снимката и попълненото те чакат 7 дни на същия телефон или компютър. Натисни „Продължи“ и довърши.",
        textEn: "If you leave halfway, the photo and what you filled in wait for 7 days on the same device. Press “Continue” to finish.",
        href: "/upload",
      },
      {
        icon: "⭐",
        bg: "Кой е оценил автобуса ти",
        en: "Who rated your bus",
        textBg: "Вече не се вижда кой каква оценка е дал. Титулярят може да поиска да види имената с копче под оценките, а админ решава за колко време. Идея на спотър.",
        textEn: "Who gave which rating is now private. A holder can ask to see the names with a button under the ratings, and an admin decides for how long. A spotter's idea.",
      },
      {
        icon: "↩",
        bg: "Изтрита по погрешка снимка се връща",
        en: "A photo deleted by mistake can come back",
        textBg: "Ако админ изтрие снимка, тя стои 30 дни в кошче и може да се върне заедно с точките, харесванията и коментарите. Смяташ, че е станала грешка? Пиши на админа.",
        textEn: "A photo deleted by an admin stays in a bin for 30 days and can come back with its points, likes and comments. Think it was a mistake? Write to the admin.",
      },
      {
        icon: "🔴",
        bg: "Число върху иконата",
        en: "A number on the icon",
        textBg: "Ако си сложил сайта като приложение, на иконата се вижда колко непрочетени известия имаш. На iPhone първо разреши известията. На някои телефони с Android излиза само точка.",
        textEn: "With the site installed as an app, its icon shows how many unread notifications you have. On iPhone, allow notifications first. Some Android phones show only a dot.",
        href: "/notifications",
      },
      {
        icon: "📤",
        bg: "Качване направо от галерията",
        en: "Upload straight from your gallery",
        textBg: "За Android с инсталирано приложение: избери снимка, натисни „Сподели“ и после „busspot“. Задържиш ли иконата, излизат „Качи снимка“, „На живо“ и „Автопарк“.",
        textEn: "On Android with the app installed: pick a photo, tap Share and then “busspot”. Hold the icon for quick links to upload, the live map and the fleet.",
      },
      {
        icon: "🚋",
        bg: "Колко коли карат в София сега",
        en: "How many vehicles run in Sofia now",
        textBg: "На началната страница се вижда колко автобуса, трамвая и тролея са по линиите в момента. Докосни и се отваря лайв картата.",
        textEn: "The home page shows how many buses, trams and trolleybuses are on the lines right now. Tap it to open the live map.",
        href: "/live",
      },
      {
        icon: "🚍",
        bg: "И колите без линия на картата",
        en: "Vehicles off duty on the map too",
        textBg: "На лайв картата на София колите, които вече не карат по линия, остават сиви там, където са видени последно. Докосни една и ще видиш кога е било и коя линия е карала.",
        textEn: "On the live map of Sofia, vehicles that are no longer on a line stay grey where they were last seen. Tap one to see when that was and which line it ran.",
        href: "/live",
      },
      {
        icon: "📖",
        bg: "Дневник на колата в София",
        en: "Vehicle diary in Sofia",
        textBg: "Докосни кола на лайв картата и отвори „Дневник“: виждаш по кои линии е карала всеки ден. Пълни се отсега нататък и пази последните две седмици.",
        textEn: "Tap a vehicle on the live map and open “Дневник” to see which lines it ran each day. It fills up from now on and keeps the last two weeks.",
        href: "/live",
      },
      {
        icon: "👀",
        bg: "Погледнете пак",
        en: "Look again",
        textBg: "Ако мислиш, че снимката ти е отказана по грешка, натисни „Погледнете пак“ в „Моите снимки“ и обясни защо. Ще я види друг админ, не този, който я е отказал.",
        textEn: "If you think your photo was rejected by mistake, press “Look again” in “My photos” and explain why. A different admin will look at it.",
        href: "/me/photos",
      },
      {
        icon: "🤝",
        bg: "Снимахме заедно",
        en: "We were there together",
        textBg: "При качване отбелязваш с кого снима, до трима души. Ако потвърдят, имената им излизат до снимката и тя се вижда и в техните профили. Точките остават за този, който я е качил.",
        textEn: "When uploading, tag who was with you, up to three people. If they confirm, their names show next to the photo and it appears on their profiles too. The uploader keeps the points.",
        href: "/upload",
      },
    ],
  },
  {
    date: "25.12.2026",
    titleBg: "🚋 Лайв карта на София",
    titleEn: "🚋 A live map of Sofia",
    items: [
      {
        icon: "🚋",
        bg: "София на живо",
        en: "Sofia live",
        textBg: "Автобусите, трамваите и тролеите на София се движат по картата в момента. Докосни кола и виж номера, закъснението и следващите спирки. Има търсене, маршрути и разписания. Отваря се от „На живо“ в долното меню.",
        textEn: "Sofia's buses, trams and trolleybuses move on the map right now. Tap one for its number, delay and next stops. There is search, trip planning and timetables. Open it from “Live” in the bottom menu.",
        img: "/updates/sofia-live.jpg",
        href: "/live",
      },
      {
        icon: "🏆",
        bg: "Класациите са в менюто ☰",
        en: "Rankings are in the ☰ menu",
        textBg: "„На живо“ зае мястото им в долното меню на телефона. На компютър са си горе, както досега.",
        textEn: "“Live” took their place in the bottom menu on phones. On a computer they are still at the top.",
        href: "/rankings",
      },
      {
        icon: "📲",
        bg: "Сайтът като приложение",
        en: "The site as an app",
        textBg: "Като отвориш картата в браузър, сайтът ти показва как да го сложиш като приложение на телефона. Безплатно е.",
        textEn: "When you open the map in a browser, the site shows you how to add it to your phone as an app. It is free.",
      },
      {
        icon: "🌊",
        bg: "Рисуван Бургас на началната",
        en: "A drawn Burgas on the home page",
        textBg: "Мостът, пристанището, остров Света Анастасия и нашите коли посрещат на началната страница, денем и нощем.",
        textEn: "The Bridge, the port, St Anastasia island and our buses greet you on the home page, by day and by night.",
        href: "/",
      },
    ],
  },
  {
    date: "25.12.2026",
    titleBg: "🎬 Пътуване по линията и старият автопарк",
    titleEn: "🎬 Ride a line and the former fleet",
    items: [
      {
        icon: "🎬",
        bg: "Пътуване по линията",
        en: "Ride a line",
        textBg: "Избери линия и натисни „Тръгни“. Пътуваш в 3D по улиците, от кабината или отвън. С „Истински снимки“ виждаш самия Бургас, сниман от улицата, там където има кадри. На спирките излизат снимки, направени там.",
        textEn: "Pick a line and press “Set off”. You ride in 3D along the streets, from the cab or outside. “Real photos” shows Burgas itself, photographed from the street, where pictures exist. Photos taken at the stops appear too.",
        img: "/updates/ride.jpg",
        href: "/lines/ride",
      },
      {
        icon: "✂️",
        bg: "Автобус от хартия",
        en: "Paper bus",
        textBg: "Девет модела от Бургас в мащаб 1:72. Избираш номер, линия и цветове, печаташ, изрязваш и сглобяваш. На сайта можеш да завъртиш готовия модел.",
        textEn: "Nine Burgas models in 1:72 scale. Choose the number, line and colours, then print, cut and build. You can turn the finished model on the site.",
        img: "/updates/paper-bus.jpg",
        href: "/paper",
      },
      {
        icon: "🛤️",
        bg: "Измисли своя линия",
        en: "Invent your own line",
        textBg: "Избери спирки, номер, цвят и кой автобус да я кара. Сайтът чертае пътя и смята километрите, времето и колко коли трябват. Другите гласуват дали биха се возили.",
        textEn: "Pick stops, a number, a colour and the bus. The site draws the route and works out distance, time and how many buses it needs. Others vote if they would ride it.",
        img: "/updates/own-line.jpg",
        href: "/lines/own",
      },
      {
        icon: "🚌",
        bg: "614 стари коли в „История“",
        en: "614 former buses in “History”",
        textBg: "Икаруси, Чавдари, Hainje, MAN и още: всяка кола с регистрацията, годините в Бургас, откъде е дошла и какво е станало с нея. Можеш да търсиш и по стар номер. По данни от busphoto.eu.",
        textEn: "Ikarus, Chavdar, Hainje, MAN and more: each with its plate, years in Burgas, where it came from and what became of it. You can search by old number too. Data from busphoto.eu.",
        img: "/updates/old-fleet.jpg",
        href: "/history",
      },
      {
        icon: "🗺️",
        bg: "Поправени линии на картата",
        en: "Corrected lines on the map",
        textBg: "Б1 и Б2 вече са по истинския си път: „Тодор Александров“, „Спортна“ и през Терминал Юг. Старата линия 13 е цялата обиколка през Елкабел и МБАЛ.",
        textEn: "B1 and B2 now follow their real route: Todor Aleksandrov, Sportna and through Terminal Yug. The old line 13 shows its full loop via Elkabel and MBAL.",
        href: "/lines/map",
      },
      {
        icon: "📱",
        bg: "Менюто на телефона",
        en: "The menu on phones",
        textBg: "Езикът и тъмният режим вече са най-горе в менюто ☰ и долната лента не ги закрива.",
        textEn: "Language and dark mode are now at the top of the ☰ menu, so the bottom bar no longer covers them.",
      },
      {
        icon: "🔄",
        bg: "Сайтът се обновява сам",
        en: "The site updates itself",
        textBg: "Ако сайтът стои отворен на телефона, след обновяване сам ще зареди новата версия. Няма да прекъсне качване или писане.",
        textEn: "If the site stays open on your phone, it now loads the new version by itself after an update. It won't interrupt an upload or typing.",
      },
    ],
  },
  {
    date: "24.12.2026",
    titleBg: "✨ Нов дизайн, реакции и снимки на цял екран",
    titleEn: "✨ New design, reactions and full-screen photos",
    items: [
      {
        icon: "✨",
        bg: "Нов дизайн и по-бърз сайт",
        en: "New look, faster site",
        textBg: "Сайтът е изчистен и по-светъл: по-големи снимки, ясни заглавия и светеща табела с последно снимани коли на началната страница. На телефона менюто долу реагира веднага, а страниците се отварят по-бързо.",
        textEn: "A cleaner, lighter design with bigger photos and a glowing sign with the latest buses on the home page. The phone menu responds instantly and pages open faster.",
        img: "/updates/new-design.jpg",
        href: "/",
      },
      {
        icon: "🔍",
        bg: "Снимка на цял екран",
        en: "Full-screen photos",
        textBg: "Докосни снимка в нейната страница и тя се отваря голяма. Приближаваш с два пръста или с двойно докосване, а затваряш с дърпане надолу, с ✕ или с „назад“.",
        textEn: "Tap a photo on its page to open it full screen. Pinch or double-tap to zoom; drag down, ✕ or Back to close.",
      },
      {
        icon: "😍",
        bg: "Реакции под снимките",
        en: "Photo reactions",
        textBg: "Освен ❤️ вече можеш да дадеш и 🔥 😮 😂 👏. Задръж сърцето или натисни 🙂 и избери. Всяка реакция се брои за едно харесване.",
        textEn: "Besides ❤️ you can now react with 🔥 😮 😂 👏. Hold the heart or press 🙂 to choose. Each reaction counts as one like.",
        img: "/updates/reactions.jpg",
      },
      {
        icon: "🎁",
        bg: "Отвори новата си карта",
        en: "Open your new card",
        textBg: "Когато ти одобрят снимка на нова кола, картата ѝ те чака обърната в „Моите карти“. Докосни я и виж дали е обикновена, рядка или легендарна.",
        textEn: "When a photo of a new bus is approved, its card waits face down in “My cards”. Tap it to see how rare it is.",
        img: "/updates/open-card.jpg",
        href: "/me/cards",
      },
      {
        icon: "📈",
        bg: "Кой кого изпреварва",
        en: "Who is overtaking whom",
        textBg: "В класациите има нова графика: мястото на най-активните спотъри по брой снимки, седмица по седмица. Докосни линия или име, за да видиш подробности.",
        textEn: "A new chart in the rankings shows the most active spotters' places week by week. Tap a line or a name for details.",
        img: "/updates/race.jpg",
        href: "/rankings",
      },
      {
        icon: "🔤",
        bg: "По-спокойно начало",
        en: "A calmer home page",
        textBg: "По-леки заглавия, по-малки снимки и повече място между нещата.",
        textEn: "Lighter headings, smaller photos and more room between things.",
        href: "/",
      },
      {
        icon: "🚏",
        bg: "Карта на линиите",
        en: "Lines map",
        textBg: "Всички линии на една карта. Избери линия и виж маршрута, спирките, километрите и кога тръгва. Докосни спирка и виж кои линии минават и кога са следващите по разписание.",
        textEn: "All lines on one map. Pick a line for its route, stops, length and departures. Tap a stop to see its lines and next scheduled buses.",
        href: "/lines/map",
      },
      {
        icon: "🕰️",
        bg: "Старите линии до 2016 г.",
        en: "The lines until 2016",
        textBg: "Превключи картата на „До 2016 г.“ и виж откъде са минавали 4, 12, 15, 211, Т1 и другите. Докосни или потърси спирка, например Булаир, и ще видиш кои линии спират там сега и кои са спирали преди. Старите разписания също са тук. По данни на Бургасбус.",
        textEn: "Switch the map to “Until 2016” to see where the former lines ran. Tap or search for a stop to see its lines today and before, with the old timetables. Based on Burgasbus data.",
        img: "/updates/old-lines.jpg",
        href: "/lines/old",
      },
      {
        icon: "🗺️",
        bg: "По-красива карта",
        en: "A nicer map",
        textBg: "На картата на снимките вместо точки вече има кръгчета със снимка и брой. Близките места се събират в едно и се разделят, като приближиш. Докосни кръгче и снимките излизат долу.",
        textEn: "The photo map now shows round photos with a count instead of dots. Nearby places merge and split as you zoom in. Tap one to see its photos.",
        href: "/map",
      },
      {
        icon: "⏳",
        bg: "Чакащите коли в колекцията",
        en: "Waiting buses in your collection",
        textBg: "Пратиш ли снимка, колата веднага се появява в „Моята колекция“ с прекъсната рамка. Щом я одобрят, рамката става нормална. Идея на спотър.",
        textEn: "Once you send a photo, the bus shows up in “My collection” with a dashed frame until it is approved. A spotter's idea.",
        href: "/me/collection",
      },
      {
        icon: "🛠",
        bg: "Поправки",
        en: "Fixes",
        textBg: "„Качвам“ вече спира след качването, при редакция на снимка можеш да отметнеш „Без реклама“, а в „Моите карти“ се вижда колко карти имаш от всяка рядкост.",
        textEn: "The upload spinner now stops when done, you can tick “No advert” when editing a photo, and “My cards” shows how many you have of each rarity.",
      },
    ],
  },
  {
    date: "16.12.2026",
    titleBg: "🚧 Обходи, нови реклами, аварии и снимка на седмицата",
    titleEn: "🚧 Detours, new adverts, breakdowns and photo of the week",
    items: [
      {
        icon: "🚧",
        bg: "Линия по променен маршрут и 🛠 авария",
        en: "Detour and breakdown ticks",
        textBg: "При качване, до линията, има две нови отметки: „🚧 Линията е по променен маршрут“ (обход заради ремонт, затворена улица, събитие) и „🛠 Колата е повредена / на буксир“. Можеш да добавиш и кратка бележка. Админът веднага вижда какво е станало.",
        textEn: "Two new ticks when uploading: the line is on a detour, or the bus is broken down / towed – with an optional note.",
        img: "/updates/detour.jpg",
        href: "/upload",
      },
      {
        icon: "🎨",
        bg: "Нова реклама",
        en: "New advert",
        textBg: "Ако колата е с реклама, която не си виждал досега, отметни „🎨 Тази реклама е нова“. Получаваш бонус точки за първа снимка с нова реклама, а титулярите на колата получават известие. Сайтът сам забелязва и смяна на рекламата и я записва в хрониката на колата.",
        textEn: "Tick “This advert is new” – you get the new-advert bonus and the bus holders get notified. Advert changes go into the bus chronicle.",
        img: "/updates/new-ad.jpg",
      },
      {
        icon: "⚠️",
        bg: "Има грешка в данните?",
        en: "Wrong data?",
        textBg: "На страницата на всяка кола, под „Данни“, има копче „⚠️ Има грешка в данните?“. Избираш какво е грешно (година, модел, рег. номер, гараж…) и пишеш кое е правилното. Админите го оправят и ти получаваш известие.",
        textEn: "Every bus page has a “Wrong data?” button. Tell us what is wrong – the admins fix it and you get notified.",
        img: "/updates/data-report.jpg",
        href: "/fleet",
      },
      {
        icon: "🏅",
        bg: "Снимка на седмицата",
        en: "Photo of the week",
        textBg: "Гласувай за най-хубавата снимка, одобрена тази седмица (с 1 глас, който можеш да смениш). В понеделник победителят получава +20 точки и известие.",
        textEn: "Vote for the best photo approved this week. On Monday the winner gets +20 points.",
        href: "/week",
      },
      {
        icon: "📌",
        bg: "Витрина в профила",
        en: "Profile showcase",
        textBg: "Закачи до 3 свои любими снимки най-отгоре в профила си – с копчето „📌 Закачи в профила“ под твоя снимка.",
        textEn: "Pin up to 3 of your favourite photos at the top of your profile.",
        href: "/me",
      },
    ],
  },
  {
    date: "16.12.2026",
    titleBg: "🎁 Подаръци, дневно сандъче, фонове и анкети",
    titleEn: "🎁 Gifts, daily chest, backgrounds and polls",
    items: [
      {
        icon: "📦",
        bg: "Дневно сандъче",
        en: "Daily chest",
        textBg: "Всеки ден в магазина те чака безплатно сандъче. Натискаш го, то се отваря и вътре има от 3 до 20 монети – а понякога и подарък от магазина! Монетите от сандъчето важат само за магазина и не местят ранга.",
        textEn: "A free chest waits for you in the shop every day: 3–20 coins, and sometimes a shop item!",
        img: "/updates/shop.jpg",
        href: "/shop",
      },
      {
        icon: "🎁",
        bg: "Подари на приятел",
        en: "Gift a friend",
        textBg: "Под всеки предмет в магазина има копче „🎁 Подари на някого“. Избираш спотър, пишеш бележка – плащаш ти, а предметът става негов. Той получава известие с бележката ти.",
        textEn: "Every shop item has a “Gift to someone” button. Pick a spotter, add a note – you pay, they get it.",
        img: "/updates/gift.jpg",
      },
      {
        icon: "🖼",
        bg: "Фон на профила",
        en: "Profile background",
        textBg: "Нов раздел „Фон“ в магазина: Море, Залез над Бургас, Депото, Нощен град, Сияние, Картата на линиите и 🎄 Коледна нощ. Сменя фона на цялата ти профилна страница.",
        textEn: "New “Background” tab in the shop – it changes the background of your whole profile page.",
        img: "/updates/background.jpg",
      },
      {
        icon: "📊",
        bg: "Анкети",
        en: "Polls",
        textBg: "Админите пускат въпроси, а ти гласуваш с едно натискане и веднага виждаш какво мислят другите. Активната анкета е на началната страница, всички са в „Анкети“.",
        textEn: "Vote with one tap and see what others think. The active poll is on the home page.",
        img: "/updates/poll.png",
        href: "/polls",
      },
      {
        icon: "🎯",
        bg: "Колко ти остава",
        en: "How much is left",
        textBg: "В „Моят профил“ виждаш колко точки ти остават до следващия ранг, колко карти имаш, кои титли са ти най-близо и колко дни до бонуса за 7 поредни дни.",
        textEn: "My profile shows how far you are from the next rank, titles, cards and the 7-day bonus.",
        href: "/me",
      },
    ],
  },
  {
    date: "15.12.2026",
    titleBg: "🛍 Магазин, титли, карти и още точки",
    titleEn: "🛍 Shop, titles, cards and more points",
    items: [
      {
        icon: "🛍",
        bg: "Магазин с монети",
        en: "Shop with coins",
        textBg: "Харчи точките си за рамка около профилната снимка, цвят и ефект на името, ефект на корицата (сняг, звезди, минаващ автобус…), титла под името и значка до него. Пробваш всичко преди да купиш. Купеното се вижда навсякъде в сайта. Рангът и класациите НЕ падат, когато харчиш!",
        textEn: "Spend your points on an avatar frame, name colour, cover effect, a title and a badge. Try before you buy. Spending does NOT lower your rank.",
        img: "/updates/shop.jpg",
        href: "/shop",
      },
      {
        icon: "❓",
        bg: "Как работи магазинът и откъде идват точките",
        en: "How the shop works and how to earn points",
        textBg: "В магазина има копче „❓ Как работи магазинът?“ с цялото обяснение и таблица с всички начини да спечелиш точки.",
        textEn: "The shop has a “❓ How does the shop work?” button with the full guide and every way to earn points.",
        img: "/updates/shop-guide.jpg",
      },
      {
        icon: "🏅",
        bg: "Заслужени титли",
        en: "Earned titles",
        textBg: "Титли, които не се купуват – отключваш ги с това, което правиш: „🌙 Нощен ловец“, „🚎 Тролейбусен фен“, „🗺 Обиколил всички линии“, „💯 Сто снимки“ и още. В магазина виждаш докъде си стигнал.",
        textEn: "Titles you can't buy – you unlock them: Night hunter, Trolleybus fan, Rode every line, Hundred shots and more.",
      },
      {
        icon: "🃏",
        bg: "Колекционерски карти",
        en: "Collectible cards",
        textBg: "Всяка кола е карта – снимаш я и картата е твоя. 💎 Легендарни, 🔮 редки и 🃏 обикновени според това колко рядко се снима колата. Виж „Моите карти“ в профила.",
        textEn: "Every bus is a card – photograph it and it's yours. Legendary, rare and common.",
        img: "/updates/cards.jpg",
        href: "/me/cards",
      },
      {
        icon: "🌟",
        bg: "Специален кадър и „Най-добрите“",
        en: "Special shot and “The best”",
        textBg: "Админите отбелязват най-хубавите снимки с 🌟 – авторът взима +25 точки, а снимката отива на страницата „Най-добрите кадри“.",
        textEn: "Admins mark the best photos with a star: +25 points and a place on “The best”.",
        href: "/best",
      },
      {
        icon: "🔥",
        bg: "Дневен бонус",
        en: "Daily bonus",
        textBg: "+1 точка за всеки ден, в който влезеш в сайта, и +10 бонус на всеки 7 поредни дни. Броячът е в „Моят профил“.",
        textEn: "+1 point every day you visit and +10 every 7 days in a row.",
      },
      {
        icon: "⏳",
        bg: "„Не е снимана от N дни“",
        en: "“Not photographed for N days”",
        textBg: "На колите, които не са снимани поне месец, пише колко дни са без снимка – отиди и я снимай!",
        textEn: "Buses not photographed for a month show how many days – go and get them!",
        href: "/fleet",
      },
    ],
  },
  {
    date: "15.12.2026",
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
        img: "/updates/cover.png",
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
        <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{bg ? "Какво ново" : "What's new"}</h1>
        <p className="mt-1 text-muted">{bg ? "Какво се промени в сайта при всяко обновяване." : "What changed on the site in each update."}</p>
      </div>
      {RELEASES.map((r) => (
        <section key={`${r.date}-${r.titleBg}`}>
          <div className="border-b-2 border-ink pb-3">
            <p className="num text-sm text-sea-600">{r.date}</p>
            <h2 className="mt-1 font-display text-2xl leading-tight">{bg ? r.titleBg : r.titleEn}</h2>
          </div>
          <ul className="divide-y divide-line">
            {r.items.map((it) => (
              <li key={it.bg} className="py-6">
                <div>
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
                  <img src={it.img} alt="" loading="lazy" className="mt-4 block max-h-[28rem] w-auto max-w-full rounded-2xl border border-line bg-canvas object-contain" />
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
