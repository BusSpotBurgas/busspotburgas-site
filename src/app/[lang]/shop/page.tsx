import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ShopClient, type ShopItem } from "@/components/Shop";
import { allRows } from "@/lib/all-rows";
import { requireUser } from "@/lib/auth";
import { hasLocale, type Locale } from "@/lib/i18n";
import { isoNow, sofiaDay } from "@/lib/photo-shared";
import type { Equip, Rarity, Slot } from "@/lib/shop";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[lang]/shop">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "Shop" : "Магазин", robots: { index: false } };
}

export default async function ShopPage({ params }: PageProps<"/[lang]/shop">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-[40rem] max-w-6xl animate-pulse px-4 py-8" />}>
      <Shop lang={lang} />
    </Suspense>
  );
}

async function Shop({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/shop`);
  const db = await createSessionClient();
  const isAdmin = user.profile.role === "admin" && user.aal === "aal2";
  const [coinsQ, itemsQ, ownedQ, earnedQ, profQ, spottersQ, chestQ, saleQ, wishes] = await Promise.all([
    db.rpc("my_coins"),
    db.from("shop_items").select("id,kind,name_bg,name_en,price,rarity,season,sale_from,sale_until,sort,active").or(isAdmin ? "active.eq.true,season.eq.admin" : "active.eq.true").order("sort"),
    db.from("shop_owned").select("item_id").eq("user_id", user.id),
    db.rpc("earned_titles", { p_user: user.id }),
    db.from("profiles").select("cover_url,equip_frame,equip_name,equip_cover,equip_title,equip_badge,equip_bg").eq("id", user.id).maybeSingle(),
    db.from("profiles").select("id,display_name,avatar_url").not("display_name", "is", null).eq("approved", true).neq("id", user.id).order("display_name").limit(2000),
    db.from("coin_bonus").select("ref").eq("user_id", user.id).eq("ref", `chest:${sofiaDay()}`).limit(1),
    db.rpc("shop_sale_prices"),
    allRows<{ user_id: string; item_id: string }>((a, b) => db.from("shop_wishes").select("user_id,item_id").order("user_id").order("item_id").range(a, b)),
  ]);
  const now = isoNow();
  const sale = new Map(((saleQ.data ?? []) as { item_id: string; sale_price: number; sale_percent: number; sale_ends: string }[]).map((s) => [s.item_id, s]));
  const items: ShopItem[] = ((itemsQ.data ?? []) as {
    id: string; kind: Slot; name_bg: string; name_en: string; price: number; rarity: Rarity; season: string | null; sale_from: string | null; sale_until: string | null;
  }[]).map((r) => ({
    id: r.id,
    kind: r.kind,
    name: lang === "en" ? r.name_en : r.name_bg,
    price: sale.get(r.id)?.sale_price ?? r.price,
    sale: sale.has(r.id) ? { old: r.price, percent: sale.get(r.id)!.sale_percent, ends: sale.get(r.id)!.sale_ends } : null,
    rarity: r.rarity,
    season: r.season,
    until: r.sale_until,
    available: r.season !== "admin" && (!r.sale_from || Date.parse(r.sale_from) <= Date.parse(now)) && (!r.sale_until || Date.parse(r.sale_until) >= Date.parse(now)),
  }));
  const p = profQ.data as { cover_url: string | null; equip_frame: string | null; equip_name: string | null; equip_cover: string | null; equip_title: string | null; equip_badge: string | null; equip_bg?: string | null } | null;
  const equip: Equip = {
    frame: p?.equip_frame ?? null,
    name: p?.equip_name ?? null,
    cover: p?.equip_cover ?? null,
    title: p?.equip_title ?? null,
    badge: p?.equip_badge ?? null,
    bg: p?.equip_bg ?? null,
  };
  return (
    <ShopClient
      lang={lang}
      coins={Number(coinsQ.data ?? 0)}
      items={items}
      owned={((ownedQ.data ?? []) as { item_id: string }[]).map((o) => o.item_id)}
      earned={((earnedQ.data ?? []) as { id: string; progress: number; goal: number }[])}
      equip={equip}
      me={{ id: user.id, name: user.profile.display_name ?? "spotter", avatar: user.profile.avatar_url ?? null, cover: p?.cover_url ?? null }}
      ready={!itemsQ.error}
      isAdmin={isAdmin}
      spotters={((spottersQ.data ?? []) as { id: string; display_name: string; avatar_url: string | null }[]).map((x) => ({ id: x.id, name: x.display_name, avatar: x.avatar_url }))}
      wishes={wishes.map((w) => ({ uid: w.user_id, item: w.item_id }))}
      chestOpened={chestQ.error ? true : (chestQ.data ?? []).length > 0}
    />
  );
}
