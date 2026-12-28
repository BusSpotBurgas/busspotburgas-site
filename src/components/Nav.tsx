"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { MAX_FAVS, favKey, useFavs } from "@/lib/favs";
import { IconBus, IconCamera, IconHome, IconLive, IconUser } from "./icons";

type Item = { href: string | null; label: string };

function isActive(pathname: string, href: string, lang: string) {
  return href === `/${lang}` ? pathname === href : pathname.startsWith(href);
}

/** BG / EN превключвател – запазва същата страница и помни избора. */
export function LangSwitch(p: { lang: string; label: string }) {
  return <LangSwitchView {...p} pathname={usePathname()} />;
}

export function LangSwitchView({ lang, label, pathname }: { lang: string; label: string; pathname: string }) {
  const rest = pathname.replace(/^\/(bg|en)(?=\/|$)/, "");
  return (
    <div role="group" aria-label={label} className="flex rounded-full border border-line bg-surface p-0.5 text-xs font-semibold">
      {(["bg", "en"] as const).map((l) => (
        <Link
          key={l}
          href={`/${l}${rest}`}
          hrefLang={l}
          aria-current={l === lang ? "true" : undefined}
          onClick={() => {
            document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
          }}
          className={`rounded-full px-2 py-1 uppercase transition-colors min-[400px]:px-2.5 ${
            l === lang ? "bg-sea-500 text-white" : "text-muted hover:text-ink"
          }`}
        >
          {l}
        </Link>
      ))}
    </div>
  );
}

/** Горно меню на компютър. */
export function TopNav(p: { lang: string; items: Item[]; soon: string }) {
  return <TopNavView {...p} pathname={usePathname()} />;
}

export function TopNavView({ lang, items, soon, pathname }: { lang: string; items: Item[]; soon: string; pathname: string }) {
  return (
    <nav className="hidden items-center gap-1 lg:flex">
      {items.map((it) =>
        it.href ? (
          <Link
            key={it.label}
            href={it.href}
            className={`whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
              isActive(pathname, it.href, lang) ? "bg-sea-50 text-sea-600" : "text-muted hover:bg-canvas hover:text-ink"
            }`}
          >
            {it.label}
          </Link>
        ) : (
          <span key={it.label} title={soon} className="cursor-default whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium text-muted/50">
            {it.label}
          </span>
        )
      )}
    </nav>
  );
}

/** Долно меню на телефон: Начало, Автопарк, „+“, На живо, Профил. */
type BottomLabels = { home: string; fleet: string; upload: string; live: string; profile: string };

export function BottomNav(p: { lang: string; labels: BottomLabels }) {
  const pathname = usePathname();
  // Докоснатият раздел светва веднага, без да чака страницата; щом адресът се смени, важи истинският
  const [tap, setTap] = useState<string | null>(null);
  const [last, setLast] = useState(pathname);
  if (last !== pathname) {
    setLast(pathname);
    setTap(null);
  }
  return <BottomNavView {...p} pathname={tap ?? pathname} onTap={setTap} />;
}

export function BottomNavView({ lang, labels, pathname, onTap }: { lang: string; labels: BottomLabels; pathname: string; onTap?: (href: string) => void }) {
  const items: { href: string | null; label: string; icon: ReactNode; main?: boolean }[] = [
    { href: `/${lang}`, label: labels.home, icon: <IconHome className="size-6" /> },
    { href: `/${lang}/fleet`, label: labels.fleet, icon: <IconBus className="size-6" /> },
    { href: `/${lang}/upload`, label: labels.upload, icon: <IconCamera className="size-6" />, main: true },
    { href: `/${lang}/live`, label: labels.live, icon: <IconLive className="size-6" /> },
    { href: `/${lang}/me`, label: labels.profile, icon: <IconUser className="size-6" /> },
  ];
  return (
    <nav
      className="fixed inset-x-3 z-40 mx-auto max-w-md rounded-[28px] bg-surface px-1.5 shadow-[0_0_0_1px_rgb(15_27_38/0.07),0_4px_12px_rgb(15_27_38/0.08),0_14px_32px_rgb(15_27_38/0.14)] lg:hidden print:hidden dark:shadow-[0_0_0_1px_var(--color-line),0_14px_32px_rgb(0_0_0/0.5)]"
      style={{ bottom: "calc(10px + env(safe-area-inset-bottom, 0px))" }}
    >
      <ul className="grid grid-cols-5">
        {items.map((it) => {
          const active = it.href ? isActive(pathname, it.href, lang) : false;
          const inner = it.main ? (
            <span className="grid h-12 w-14 place-items-center rounded-[20px] bg-sea-500 text-white">{it.icon}</span>
          ) : (
            <span className="relative grid h-7 w-12 place-items-center">
              {/* избраният раздел – синьо петно, което се разгъва */}
              <span className={`absolute inset-0 rounded-full bg-sea-100 transition-[opacity,scale] duration-200 ease-out ${active ? "scale-100 opacity-100" : "scale-50 opacity-0"}`} />
              <span className="relative">{it.icon}</span>
            </span>
          );
          const cls = `flex h-[66px] touch-manipulation flex-col items-center justify-center gap-0.5 text-[11.5px] font-semibold transition-transform duration-100 active:scale-95 ${
            active ? "text-sea-600" : it.href ? "text-muted" : "text-muted/45"
          }`;
          return (
            <li key={it.label}>
              {it.href ? (
                <Link
                  href={it.href}
                  className={cls}
                  aria-current={active ? "page" : undefined}
                  onClick={(e) => {
                    if (it.href && !e.metaKey && !e.ctrlKey && !e.shiftKey) onTap?.(it.href);
                  }}
                >
                  {inner}
                  <span className={it.main ? "sr-only" : undefined}>{it.label}</span>
                </Link>
              ) : (
                <span className={cls} aria-disabled="true">
                  {inner}
                  <span>{it.label}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** 📌 Копчето, с което се избират любимите раздели в менюто. */
function PickButton({ picking, count, en, onClick }: { picking: boolean; count: number; en: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={picking}
      onClick={onClick}
      className={`min-h-9 rounded-full border px-3.5 text-[13px] font-semibold ${picking ? "border-sea-500 bg-sea-500 text-white" : "border-line bg-surface text-ink hover:border-sea-300"}`}
    >
      {picking ? (en ? `Done · ${count} of ${MAX_FAVS}` : `Готово · ${count} от ${MAX_FAVS}`) : `📌 ${count ? (en ? "Change favourites" : "Смени любимите") : en ? "Pick favourites" : "Избери любими"}`}
    </button>
  );
}

/** Бутон ☰ на телефона – всички раздели (на телефона горното меню не се вижда). */
export function MobileMenu({ items, label, extra }: { items: { href: string; label: string; icon: string }[]; label: string; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const { favs, toggle } = useFavs();
  const pathname = usePathname();
  const en = pathname.startsWith("/en");
  const pinned = favs.flatMap((k) => items.find((it) => favKey(it.href) === k) ?? []);
  // при смяна на страницата менюто се затваря само
  const [at, setAt] = useState(pathname);
  if (at !== pathname) {
    setAt(pathname);
    setOpen(false);
  }
  return (
    <div className="shrink-0 lg:hidden">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setPicking(false);
        }}
        className="grid size-8 place-items-center rounded-full text-xl text-muted hover:bg-canvas hover:text-ink min-[400px]:size-9"
      >
        {open ? "✕" : "☰"}
      </button>
      {open && (
        <>
          <button type="button" aria-hidden="true" tabIndex={-1} onClick={() => setOpen(false)} className="fixed inset-0 top-16 z-40 bg-black/20" />
          <nav className="menu-in fixed inset-x-0 top-16 z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-b border-line bg-surface p-3 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] shadow-lift">
            {/* Езикът и темата са най-горе, а отдолу има място – долната лента стои над менюто и иначе ги закрива */}
            {extra && <div className="mb-3 flex items-center justify-center gap-3 border-b border-line pb-3 sm:hidden">{extra}</div>}
            {!picking && pinned.length > 0 && (
              <ul aria-label={en ? "Favourites" : "Любими"} className="mb-3 grid grid-cols-4 gap-1.5 rounded-2xl bg-sea-50 p-1.5">
                {pinned.map((it) => (
                  <li key={it.href} className="min-w-0">
                    <Link href={it.href} className="flex h-full flex-col items-center gap-1 rounded-xl px-0.5 py-2 text-center text-[11.5px] font-semibold leading-tight text-sea-700">
                      <span className="text-2xl" aria-hidden="true">{it.icon}</span>
                      <span className="line-clamp-2 max-w-full break-words">{it.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <div className="sticky top-0 z-10 mb-3 flex items-center justify-center gap-3 bg-surface">
              {picking && <span className="text-[13px] text-muted">{en ? "Tap up to 4" : "Докосни до 4"}</span>}
              <PickButton picking={picking} count={pinned.length} en={en} onClick={() => setPicking(!picking)} />
            </div>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {items.map((it) => {
                const fav = favs.includes(favKey(it.href));
                const on = picking ? fav : pathname.startsWith(it.href);
                const cls = `relative flex size-full flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2.5 text-center text-[13px] font-semibold min-[400px]:text-sm ${
                  on ? "border-sea-500 bg-sea-50 text-sea-700" : "border-line bg-surface hover:border-sea-300"
                }`;
                const inner = (
                  <>
                    <span className="text-xl" aria-hidden="true">{it.icon}</span>
                    <span className="max-w-full truncate leading-tight">{it.label}</span>
                  </>
                );
                return (
                  <li key={it.href}>
                    {picking ? (
                      <button type="button" aria-pressed={fav} disabled={!fav && favs.length >= MAX_FAVS} onClick={() => toggle(it.href)} className={`${cls} disabled:opacity-45`}>
                        {fav && <span className="absolute right-1.5 top-1 text-sm" aria-hidden="true">📌</span>}
                        {inner}
                      </button>
                    ) : (
                      <Link href={it.href} className={cls}>
                        {inner}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        </>
      )}
    </div>
  );
}

export type MenuGroup = { title: string; items: { href: string; label: string; icon: string; hint?: string }[] };

/**
 * Голямото меню за компютър: бутон „Всички“ горе вдясно → панел с всички раздели по групи.
 * Отваря се с плавна анимация; затваря се с Esc, клик навън или при смяна на страницата.
 */
export function DesktopMenu({ groups, label, extra }: { groups: MenuGroup[]; label: string; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const { favs, toggle } = useFavs();
  const pathname = usePathname();
  const en = pathname.startsWith("/en");
  const pinned = favs.flatMap((k) => groups.flatMap((g) => g.items).find((it) => favKey(it.href) === k) ?? []);
  const [at, setAt] = useState(pathname);
  if (at !== pathname) {
    setAt(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  let i = 0;
  return (
    <div className="relative hidden lg:block">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => {
          setOpen(!open);
          setPicking(false);
        }}
        aria-label={label}
        className={`group flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-2 xl:px-3.5 xl:py-1.5 text-sm font-semibold transition-all duration-300 ${
          open ? "border-sea-500 bg-sea-500 text-white shadow-[0_6px_20px_-6px_rgba(11,111,164,0.6)]" : "border-line bg-surface hover:border-sea-300 hover:bg-sea-50"
        }`}
      >
        <span className="relative block h-3 w-4" aria-hidden="true">
          <span className={`absolute left-0 h-0.5 w-4 rounded bg-current transition-all duration-300 ${open ? "top-1.5 rotate-45" : "top-0"}`} />
          <span className={`absolute left-0 top-1.5 h-0.5 w-4 rounded bg-current transition-opacity duration-200 ${open ? "opacity-0" : "opacity-100"}`} />
          <span className={`absolute left-0 h-0.5 w-4 rounded bg-current transition-all duration-300 ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
        </span>
        <span className="hidden xl:inline">{label}</span>
      </button>

      {/* фон – клик навън затваря */}
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={() => setOpen(false)}
        className={`fixed inset-0 top-16 z-40 cursor-default bg-black/30 transition-opacity duration-300 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />

      <nav
        aria-label={label}
        className={`absolute right-0 top-[calc(100%+0.9rem)] z-50 max-h-[calc(100dvh-6rem)] w-[min(66rem,calc(100vw-2rem))] origin-top-right overflow-y-auto overscroll-contain rounded-[1.6rem] border border-line bg-surface px-5 py-4 shadow-lift transition-all duration-300 ease-out ${
          open ? "visible translate-y-0 scale-100 opacity-100" : "invisible -translate-y-3 scale-[0.97] opacity-0"
        }`}
      >
        {!picking && pinned.length > 0 && (
          <ul aria-label={en ? "Favourites" : "Любими"} className="mb-3 grid grid-cols-4 gap-2 rounded-2xl bg-sea-50 p-1.5">
            {pinned.map((it) => (
              <li key={it.href} className="min-w-0">
                <Link href={it.href} className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-semibold text-sea-700 hover:bg-surface">
                  <span className="text-lg" aria-hidden="true">{it.icon}</span>
                  <span className="truncate">{it.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-4 gap-5">
          {groups.map((g) => (
            <div key={g.title}>
              <p className="mb-2 px-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{g.title}</p>
              <ul className="space-y-1">
                {g.items.map((it) => {
                  const delay = 7 * i++;
                  const fav = favs.includes(favKey(it.href));
                  const active = picking ? fav : pathname.startsWith(it.href);
                  const cls = `group/item flex w-full items-start gap-2.5 rounded-xl px-2 py-1.5 text-left transition disabled:opacity-45 ${active ? "bg-sea-50 text-sea-700" : "hover:bg-canvas"}`;
                  const inner = (
                    <>
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-canvas text-lg transition-transform duration-200 group-hover/item:-rotate-6 group-hover/item:scale-110">
                        {picking && fav ? "📌" : it.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold leading-tight">{it.label}</span>
                        {it.hint && <span className="block text-xs leading-snug text-muted">{it.hint}</span>}
                      </span>
                    </>
                  );
                  return (
                    <li
                      key={it.href}
                      className={`transition-all duration-300 ease-out ${open ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
                      style={{ transitionDelay: open ? `${delay}ms` : "0ms" }}
                    >
                      {picking ? (
                        <button type="button" aria-pressed={fav} disabled={!fav && favs.length >= MAX_FAVS} onClick={() => toggle(it.href)} className={cls}>
                          {inner}
                        </button>
                      ) : (
                        <Link href={it.href} className={cls}>
                          {inner}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
          <PickButton picking={picking} count={pinned.length} en={en} onClick={() => setPicking(!picking)} />
          {picking && <span className="text-sm text-muted">{en ? "Click up to 4 sections" : "Натисни до 4 раздела"}</span>}
          <div className="ml-auto flex items-center gap-3">{extra}</div>
        </div>
      </nav>
    </div>
  );
}
