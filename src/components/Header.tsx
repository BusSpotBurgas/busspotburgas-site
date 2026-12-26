import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getUnreadCount } from "@/lib/social";
import type { Dictionary, Locale } from "@/lib/i18n";
import { IconBell, IconSearch } from "./icons";
import { InstallApp, ThemeToggle } from "./Extras";
import { XmasToggle } from "./Xmas";
import { AppBadge } from "./AppBadge";
import { Logo } from "./Logo";
import { DesktopMenu, LangSwitch, LangSwitchView, MobileMenu, TopNav, TopNavView, type MenuGroup } from "./Nav";
import { Avatar } from "./Avatar";

export function Header({ lang, t }: { lang: Locale; t: Dictionary }) {
  const items = [
    { href: `/${lang}/fleet`, label: t.nav.fleet },
    { href: `/${lang}/history`, label: t.nav.history },
    { href: `/${lang}/lines`, label: t.nav.lines },
    { href: `/${lang}/rankings`, label: t.nav.rankings },
    { href: `/${lang}/signs`, label: t.nav.signs },
    { href: `/${lang}/spotters`, label: t.nav.spotters },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface lg:bg-surface/90 lg:backdrop-blur print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1.5 px-2.5 min-[400px]:gap-2 min-[400px]:px-3 sm:gap-3 sm:px-4">
        <Link href={`/${lang}`} aria-label={t.nav.home} className="shrink-0">
          <Logo />
        </Link>
        <Suspense fallback={<TopNavView lang={lang} items={items} soon={t.nav.soon} pathname="" />}>
          <TopNav lang={lang} items={items} soon={t.nav.soon} />
        </Suspense>
        <div className="ml-auto flex items-center gap-0.5 min-[400px]:gap-1 sm:gap-2">
          {/* Търсачката е само иконка – менюто с 6 раздела иначе не се побира */}
          <Link href={`/${lang}/search`} aria-label={t.search.title} title={t.search.title} className="grid size-8 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink min-[400px]:size-9">
            <IconSearch className="size-5" />
          </Link>
          <Suspense fallback={<span className="grid size-8 place-items-center text-muted min-[400px]:size-9"><IconBell className="size-5" /></span>}>
            <Bell lang={lang} label={t.nav.notifications} />
          </Suspense>
          {/* На телефона тези бутони са в менюто ☰ – иначе редът не се побира */}
          <div className="hidden sm:contents lg:hidden">
            <XmasToggle label={{ on: t.extras.xmasOn, off: t.extras.xmasOff }} />
            <ThemeToggle label={t.extras.theme} />
            <Suspense fallback={<LangSwitchView lang={lang} label={t.nav.language} pathname={`/${lang}`} />}>
              <LangSwitch lang={lang} label={t.nav.language} />
            </Suspense>
          </div>
          <Suspense fallback={<span className="hidden size-9 sm:block" />}>
            <UserSlot lang={lang} t={t} />
          </Suspense>
          <Suspense fallback={<span className="hidden h-8 w-24 lg:block" />}>
            <DesktopMenu
              label={lang === "en" ? "All" : "Всички"}
              groups={menuGroups(lang, t)}
              extra={
                <>
                  <XmasToggle label={{ on: t.extras.xmasOn, off: t.extras.xmasOff }} />
                  <ThemeToggle label={t.extras.theme} />
                  <Suspense fallback={<LangSwitchView lang={lang} label={t.nav.language} pathname={`/${lang}`} />}>
                    <LangSwitch lang={lang} label={t.nav.language} />
                  </Suspense>
                </>
              }
            />
          </Suspense>
          <Suspense fallback={<span className="grid size-8 place-items-center text-xl text-muted min-[400px]:size-9 lg:hidden">☰</span>}>
            <MobileMenu
              label={t.nav.menu}
              extra={
                <>
                  <XmasToggle label={{ on: t.extras.xmasOn, off: t.extras.xmasOff }} />
                  <ThemeToggle label={t.extras.theme} />
                  <Suspense fallback={<LangSwitchView lang={lang} label={t.nav.language} pathname={`/${lang}`} />}>
                    <LangSwitch lang={lang} label={t.nav.language} />
                  </Suspense>
                </>
              }
              items={[
                { href: `/${lang}/updates`, label: lang === "en" ? "What's new" : "Какво ново", icon: "✨" },
                { href: `/${lang}/fleet`, label: t.nav.fleet, icon: "🚌" },
                { href: `/${lang}/history`, label: t.nav.history, icon: "📜" },
                { href: `/${lang}/lines`, label: t.nav.lines, icon: "🗺️" },
                { href: `/${lang}/lines/ride`, label: lang === "en" ? "Ride a line" : "Пътуване по линията", icon: "🎬" },
                { href: `/${lang}/lines/own`, label: lang === "en" ? "Invent a line" : "Измисли своя линия", icon: "🛤️" },
                { href: `/${lang}/rankings`, label: t.nav.rankings, icon: "🏆" },
                { href: `/${lang}/live`, label: t.nav.live, icon: "🚋" },
                { href: `/${lang}/signs`, label: t.nav.signs, icon: "🪧" },
                { href: `/${lang}/spotters`, label: t.nav.spotters, icon: "👥" },
                { href: `/${lang}/games`, label: t.nav.mGames, icon: "🎮" },
                { href: `/${lang}/me/cards`, label: lang === "en" ? "My cards" : "Моите карти", icon: "🃏" },
                { href: `/${lang}/shop`, label: lang === "en" ? "Shop" : "Магазин", icon: "🛍" },
                { href: `/${lang}/best`, label: lang === "en" ? "The best" : "Най-добрите", icon: "🌟" },
                { href: `/${lang}/week`, label: lang === "en" ? "Photo of the week" : "Снимка на седмицата", icon: "🏅" },
                { href: `/${lang}/map`, label: t.nav.mMap, icon: "📍" },
                { href: `/${lang}/challenges`, label: t.nav.mChallenges, icon: "🎯" },
                { href: `/${lang}/requests`, label: lang === "en" ? "Photo requests" : "Заявки за снимки", icon: "📣" },
                { href: `/${lang}/models`, label: t.nav.mModels, icon: "⚖️" },
                { href: `/${lang}/polls`, label: lang === "en" ? "Polls" : "Анкети", icon: "📊" },
                { href: `/${lang}/ideas`, label: t.nav.mIdeas, icon: "💡" },
                { href: `/${lang}/sticker`, label: lang === "en" ? "QR sticker" : "Стикер с QR", icon: "🏷" },
                { href: `/${lang}/paper`, label: lang === "en" ? "Paper bus" : "Автобус от хартия", icon: "✂️" },
                { href: `/${lang}/help`, label: t.nav.mHelp, icon: "❓" },
              ]}
            />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

/** Всички раздели по групи – за голямото меню на компютър */
function menuGroups(lang: Locale, t: Dictionary): MenuGroup[] {
  const bg = lang !== "en";
  const l = (p: string) => `/${lang}${p}`;
  return [
    {
      title: bg ? "Разгледай" : "Explore",
      items: [
        { href: l("/fleet"), label: t.nav.fleet, icon: "🚌", hint: bg ? "Всички коли по номер" : "Every bus by number" },
        { href: l("/history"), label: t.nav.history, icon: "📜", hint: bg ? "Бракувани и стари коли" : "Retired buses" },
        { href: l("/lines"), label: t.nav.lines, icon: "🗺️", hint: bg ? "Маршрути и разписания" : "Routes and timetables" },
        { href: l("/live"), label: t.nav.live, icon: "🚋", hint: bg ? "Къде са колите в София сега" : "Sofia's vehicles right now" },
        { href: l("/lines/ride"), label: bg ? "Пътуване по линията" : "Ride a line", icon: "🎬", hint: bg ? "3D гледка от кабината" : "3D view from the cab" },
        { href: l("/best"), label: bg ? "Най-добрите" : "The best", icon: "🌟", hint: bg ? "Специалните кадри" : "Special shots" },
        { href: l("/week"), label: bg ? "Снимка на седмицата" : "Photo of the week", icon: "🏅", hint: bg ? "Гласувай за най-хубавата" : "Vote for the best" },
        { href: l("/map"), label: t.nav.mMap, icon: "📍", hint: bg ? "Къде са снимани" : "Where photos were taken" },
        { href: l("/models"), label: t.nav.mModels, icon: "⚖️", hint: bg ? "Сравни моделите" : "Compare models" },
        { href: l("/signs"), label: t.nav.signs, icon: "🪧", hint: bg ? "Симулатор на табелите" : "Sign simulator" },
      ],
    },
    {
      title: bg ? "Играй" : "Play",
      items: [
        { href: l("/rankings"), label: t.nav.rankings, icon: "🏆", hint: bg ? "Топ спотъри и коли" : "Top spotters and buses" },
        { href: l("/challenges"), label: t.nav.mChallenges, icon: "🎯", hint: bg ? "Мисии и бонус точки" : "Missions and bonus points" },
        { href: l("/lines/own"), label: bg ? "Измисли своя линия" : "Invent a line", icon: "🛤️", hint: bg ? "Спирки, номер и автобус" : "Stops, number and bus" },
        { href: l("/games"), label: t.nav.mGames, icon: "🎮", hint: bg ? "Познай колата и още" : "Guess the bus and more" },
        { href: l("/me/cards"), label: bg ? "Моите карти" : "My cards", icon: "🃏", hint: bg ? "Събери тестето с коли" : "Collect the bus deck" },
        { href: l("/shop"), label: bg ? "Магазин" : "Shop", icon: "🛍", hint: bg ? "Рамки, ефекти, титли за монети" : "Frames, effects, titles for coins" },
        { href: l("/requests"), label: bg ? "Заявки за снимки" : "Photo requests", icon: "📣", hint: bg ? "+15 т. за поискана снимка" : "+15 pts per requested photo" },
      ],
    },
    {
      title: bg ? "Общност" : "Community",
      items: [
        { href: l("/spotters"), label: t.nav.spotters, icon: "👥", hint: bg ? "Кой кои коли има" : "Who holds which bus" },
        { href: l("/compare"), label: t.compare.title, icon: "🆚", hint: bg ? "Ти срещу друг спотър" : "You vs another spotter" },
        { href: l("/polls"), label: bg ? "Анкети" : "Polls", icon: "📊", hint: bg ? "Гласувай и виж резултата" : "Vote and see results" },
        { href: l("/ideas"), label: t.nav.mIdeas, icon: "💡", hint: bg ? "Предложи нещо за сайта" : "Suggest something" },
        { href: l("/sticker"), label: bg ? "Стикер с QR" : "QR sticker", icon: "🏷", hint: bg ? "Направи и разпечатай" : "Make and print" },
        { href: l("/paper"), label: bg ? "Автобус от хартия" : "Paper bus", icon: "✂️", hint: bg ? "Печатай, изрежи, сглоби" : "Print, cut, build" },
      ],
    },
    {
      title: bg ? "Още" : "More",
      items: [
        { href: l("/updates"), label: bg ? "Какво ново" : "What's new", icon: "✨", hint: bg ? "Последните обновявания" : "Latest updates" },
        { href: l("/help"), label: t.nav.mHelp, icon: "❓", hint: bg ? "Как работи сайтът" : "How the site works" },
        { href: l("/rules"), label: t.footer.rules, icon: "📋", hint: bg ? "Правила за снимките" : "Photo rules" },
        { href: l("/search"), label: t.search.title, icon: "🔍", hint: bg ? "Номер, линия, реклама" : "Number, line, advert" },
      ],
    },
  ];
}

/** Камбанката с брояча на непрочетените известия. */
async function Bell({ lang, label }: { lang: Locale; label: string }) {
  const user = await getCurrentUser();
  const count = user ? await getUnreadCount(user.id) : 0;
  return (
    <Link
      href={user ? `/${lang}/notifications` : `/${lang}/login`}
      aria-label={count ? `${label} (${count})` : label}
      className="relative grid size-8 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink min-[400px]:size-9"
    >
      <IconBell className="size-5" />
      {user && <AppBadge count={count} />}
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid min-w-4.5 place-items-center rounded-full bg-scrapped px-1 text-[10px] font-bold leading-4.5 text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

/** Вход или снимката на спотъра (чете бисквитката – затова е в <Suspense>). */
async function UserSlot({ lang, t }: { lang: Locale; t: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link href={`/${lang}/login`} className="hidden rounded-full bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600 sm:inline-block">
        {t.nav.login}
      </Link>
    );
  }
  return (
    <Link href={`/${lang}/me`} aria-label={t.nav.profile} className="hidden sm:block">
      <Avatar url={user.profile.avatar_url} name={user.profile.display_name ?? user.email} size="size-9 text-sm" uid={user.id} />
    </Link>
  );
}

export function Footer({ t, lang }: { t: Dictionary; lang: Locale }) {
  return (
    <footer className="mt-16 border-t border-line pb-28 lg:pb-0 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>{t.footer.tagline}</p>
        <nav className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href={`/${lang}/updates`} className="hover:text-ink">✨ {lang === "en" ? "What's new" : "Какво ново"}</Link>
          <Link href={`/${lang}/help`} className="hover:text-ink">❓ {t.footer.help}</Link>
          <Link href={`/${lang}/ideas`} className="hover:text-ink">💡 {t.footer.ideas}</Link>
          <Link href={`/${lang}/games`} className="hover:text-ink">🎮 {t.games.title}</Link>
          <Link href={`/${lang}/spotters`} className="hover:text-ink">👥 {t.spotters.title}</Link>
          <Link href={`/${lang}/models`} className="hover:text-ink">⚖️ {t.models.title}</Link>
          <InstallApp t={t.extras.install} />
          <XmasToggle variant="text" label={{ on: t.extras.xmasOn, off: t.extras.xmasOff }} />
          <Link href={`/${lang}/rules`} className="hover:text-ink">{t.footer.rules}</Link>
          <Link href={`/${lang}/privacy`} className="hover:text-ink">{t.footer.privacy}</Link>
          <a href="https://www.tiktok.com/@busspotburgas_site" target="_blank" rel="noopener noreferrer" className="hover:text-ink">
            TikTok
          </a>
          <a href="mailto:busspotburgas@gmail.com" className="text-sea-600 hover:underline">
            {t.footer.contact}
          </a>
        </nav>
      </div>
    </footer>
  );
}
