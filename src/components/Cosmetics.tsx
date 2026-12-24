"use client";

import { createContext, useContext, type ReactNode } from "react";
import { BADGE_EMOJI, NO_EQUIP, bgClass, nameClass, titleText, type Equip } from "@/lib/shop";

// Кой спотър какво е сложил от магазина – зарежда се веднъж в layout-а и се ползва навсякъде.
const Ctx = createContext<Record<string, Equip>>({});

export function CosmeticsProvider({ map, children }: { map: Record<string, Equip>; children: ReactNode }) {
  return <Ctx.Provider value={map}>{children}</Ctx.Provider>;
}

export function useEquip(uid: string | null | undefined): Equip {
  const map = useContext(Ctx);
  return (uid && map[uid]) || NO_EQUIP;
}

/** Името на спотъра с купения цвят/ефект и значка; по желание и титлата отдолу */
export function SpotterName({
  uid,
  name,
  lang = "bg",
  showTitle = false,
  className = "",
  override,
}: {
  uid: string | null | undefined;
  name: string | null | undefined;
  lang?: string;
  showTitle?: boolean;
  className?: string;
  /** за прегледа в магазина – показва избраното, без да е сложено */
  override?: Partial<Equip>;
}) {
  const e = { ...useEquip(uid), ...override };
  const title = titleText(e.title, lang);
  return (
    <>
      <span className={`${nameClass(e.name)} ${className}`}>{name}</span>
      {e.badge && BADGE_EMOJI[e.badge] && <span className="ml-1 inline-block" aria-hidden="true">{BADGE_EMOJI[e.badge]}</span>}
      {showTitle && title && <span className="block text-xs font-semibold tracking-wide text-muted">{title}</span>}
    </>
  );
}

/** Ефектът на корицата (сняг, звезди…) – слага се върху синьото поле / снимката на корицата */
export function CoverFx({ uid }: { uid: string | null | undefined }) {
  const e = useEquip(uid);
  return e.cover ? <span className={`cv cv-${e.cover.replace("cv_", "")}`} /> : null;
}

/** Само титлата (под името в профила) */
export function TitleLine({ uid, lang = "bg" }: { uid: string | null | undefined; lang?: string }) {
  const t = titleText(useEquip(uid).title, lang);
  return t ? <p className="text-sm font-bold tracking-wide text-sea-700">{t}</p> : null;
}

/** Фонът на профилната страница (купен от магазина) – слой зад цялото съдържание */
export function ProfileBg({ uid, override }: { uid: string | null | undefined; override?: string | null }) {
  const own = useEquip(uid).bg;
  const id = override !== undefined ? override : own;
  return id ? <div className={`${bgClass(id)} pointer-events-none fixed inset-0 -z-10`} aria-hidden="true" /> : null;
}
