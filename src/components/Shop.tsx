"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { buyItemAction, equipAction, wishAction } from "@/lib/shop-actions";
import { ADMIN_SET, BADGE_EMOJI, EARNED_HOW, RARITY_UI, SLOTS, TITLES, bgClass, coverClass, frameClass, nameClass, titleText, type Equip, type Rarity, type Slot } from "@/lib/shop";
import { EARN, GUIDE } from "@/lib/shop-guide";
import { BusSilhouette } from "./BusSilhouette";
import { Confetti } from "./GameClient";
import { DailyChest, GiftModal, PromoCode, type Spotter } from "./ShopExtras";

export type ShopItem = { id: string; kind: Slot; name: string; price: number; sale: { old: number; percent: number; ends: string } | null; rarity: Rarity; season: string | null; until: string | null; available: boolean };
type Earned = { id: string; progress: number; goal: number };

const TABS: { slot: Slot; bg: string; en: string; icon: string; hintBg: string; hintEn: string }[] = [
  { slot: "frame", bg: "Рамки", en: "Frames", icon: "🖼", hintBg: "Около профилната ти снимка – навсякъде в сайта", hintEn: "Around your avatar – everywhere" },
  { slot: "name", bg: "Име", en: "Name", icon: "✍️", hintBg: "Цвят и ефект на името ти", hintEn: "Colour and effect of your name" },
  { slot: "cover", bg: "Корица", en: "Cover", icon: "🌌", hintBg: "Ефект върху корицата на профила", hintEn: "Effect on your profile cover" },
  { slot: "title", bg: "Титли", en: "Titles", icon: "🏷", hintBg: "Под името ти – купени или заслужени", hintEn: "Under your name – bought or earned" },
  { slot: "badge", bg: "Значки", en: "Badges", icon: "✨", hintBg: "Емоджи до името ти", hintEn: "An emoji next to your name" },
  { slot: "bg", bg: "Фон", en: "Background", icon: "🖼", hintBg: "Фонът на цялата ти профилна страница", hintEn: "The background of your whole profile page" },
];

/** Анимиран брояч на монетите */
function Coins({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (shown === value) return;
    const step = Math.max(1, Math.ceil(Math.abs(value - shown) / 20));
    const id = setTimeout(() => setShown((s) => (s < value ? Math.min(value, s + step) : Math.max(value, s - step))), 25);
    return () => clearTimeout(id);
  }, [shown, value]);
  return <span className="num">{shown.toLocaleString("bg-BG")}</span>;
}

function Avatar({ url, name, frame, size = "size-24 text-4xl" }: { url: string | null; name: string; frame: string | null; size?: string }) {
  const pic = url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={`${size} rounded-full object-cover ring-2 ring-white`} />
  ) : (
    <span className={`${size} grid place-items-center rounded-full bg-sea-100 font-display font-bold text-sea-600 ring-2 ring-white`}>{name.charAt(0).toUpperCase()}</span>
  );
  return frame ? <span className={`${frameClass(frame)} inline-flex shrink-0`}>{pic}</span> : pic;
}

/** Малкото изображение на предмета в картата */
function ItemVisual({ it, me }: { it: ShopItem; me: { name: string; avatar: string | null } }) {
  if (it.kind === "frame") return <Avatar url={me.avatar} name={me.name} frame={it.id} size="size-16 text-2xl" />;
  if (it.kind === "name") return <span className={`font-display text-xl font-extrabold ${nameClass(it.id)}`}>{me.name}</span>;
  if (it.kind === "bg")
    return (
      <span className="relative block h-16 w-full overflow-hidden rounded-xl border border-line">
        <span className={`${bgClass(it.id)} absolute inset-0 !opacity-100`} />
        <span className="absolute inset-x-3 top-3 h-3 rounded bg-white/80" />
        <span className="absolute inset-x-3 top-8 h-5 rounded bg-white/90" />
      </span>
    );
  if (it.kind === "badge") return <span className="text-5xl drop-shadow-sm">{BADGE_EMOJI[it.id]}</span>;
  if (it.kind === "title") return <span className="rounded-full bg-canvas px-3 py-1.5 text-center text-sm font-bold">{TITLES[it.id]?.bg ?? it.name}</span>;
  return (
    <span className="relative block h-16 w-full overflow-hidden rounded-xl bg-gradient-to-r from-sea-500 to-sea-700">
      <span className={coverClass(it.id)} />
    </span>
  );
}

export function ShopClient({
  lang,
  coins: startCoins,
  items,
  owned: startOwned,
  earned,
  equip: startEquip,
  me,
  ready,
  isAdmin = false,
  spotters = [],
  wishes: startWishes = [],
  chestOpened = true,
}: {
  lang: string;
  coins: number;
  items: ShopItem[];
  owned: string[];
  earned: Earned[];
  equip: Equip;
  me: { id: string; name: string; avatar: string | null; cover: string | null };
  ready: boolean;
  /** админите слагат всичко безплатно */
  isAdmin?: boolean;
  /** на кого може да се подари */
  spotters?: Spotter[];
  /** желанията на всички */
  wishes?: { uid: string; item: string }[];
  /** отворено ли е днешното сандъче */
  chestOpened?: boolean;
}) {
  const bg = lang !== "en";
  const router = useRouter();
  const [coins, setCoins] = useState(startCoins);
  const [owned, setOwned] = useState<string[]>(startOwned);
  const [equip, setEquip] = useState<Equip>(startEquip);
  const [tab, setTab] = useState<Slot | "admin" | "wish">("frame");
  const [tryOn, setTryOn] = useState<Partial<Equip>>({});
  const [confirm, setConfirm] = useState<ShopItem | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; t: string } | null>(null);
  const [boom, setBoom] = useState(0);
  const [help, setHelp] = useState(false);
  const [gift, setGift] = useState<ShopItem | null>(null);
  const [giftTo, setGiftTo] = useState<Spotter | null>(null);
  const [wishes, setWishes] = useState<string[]>(startWishes.filter((w) => w.uid === me.id).map((w) => w.item));
  const [pending, run] = useTransition();

  const look: Equip = { ...equip, ...tryOn };
  const list = useMemo(() => items.filter((i) => (tab === "admin" ? i.season === "admin" : i.kind === tab && i.season !== "admin")), [items, tab]);
  const unlocked = earned.filter((e) => e.progress >= e.goal).map((e) => e.id);
  const fmtUntil = (iso: string) => new Date(iso).toLocaleDateString(bg ? "bg-BG" : "en-GB", { day: "numeric", month: "short", timeZone: "Europe/Sofia" });

  // намалението свършва в полунощ – показва се последният му ден
  const lastDay = (iso: string) => fmtUntil(new Date(Date.parse(iso) - 1000).toISOString());
  const onSale = items.filter((i) => i.sale && i.available);
  const saleEnds = [...new Set(onSale.map((i) => i.sale!.ends))];
  const itemName = (it: ShopItem) => (it.kind === "title" ? titleText(it.id, lang) : it.kind === "badge" ? `${BADGE_EMOJI[it.id] ?? ""} ${it.name}`.trim() : it.name);
  const wished = items.filter((i) => wishes.includes(i.id) && !owned.includes(i.id));
  const others = spotters
    .map((s) => ({ s, list: items.filter((i) => i.season !== "admin" && startWishes.some((w) => w.uid === s.id && w.item === i.id)) }))
    .filter((x) => x.list.length);

  const flash = (ok: boolean, t: string) => {
    setToast({ ok, t });
    setTimeout(() => setToast(null), 3200);
  };
  const doEquip = (slot: Slot, id: string | null) =>
    run(async () => {
      const r = await equipAction(slot, id);
      if ("error" in r) return flash(false, bg ? "Не стана – опитай пак." : "Failed – try again.");
      setEquip((e) => ({ ...e, [slot]: id }));
      // махаме ключа изцяло – „undefined“ би скрил току-що сложеното в прегледа
      setTryOn((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== slot)));
      flash(true, id ? (bg ? "Сложено ✔ Вижда се навсякъде в сайта." : "Equipped ✔ Visible everywhere.") : bg ? "Свалено." : "Removed.");
      router.refresh();
    });
  const doWish = (it: ShopItem) =>
    run(async () => {
      const on = !wishes.includes(it.id);
      const r = await wishAction(it.id, on).catch(() => ({ error: "generic" }));
      if ("error" in r)
        return flash(false, r.error === "too_many" ? (bg ? "До 10 желания. Махни някое." : "Up to 10 wishes. Remove one first.") : r.error === "not_approved" ? (bg ? "Профилът ти още не е одобрен." : "Your profile is not approved yet.") : bg ? "Не стана – опитай пак." : "Failed – try again.");
      setWishes((w) => (on ? [...w, it.id] : w.filter((x) => x !== it.id)));
      flash(true, on ? (bg ? "В желанията ти е 💝" : "Added to your wishes 💝") : bg ? "Махнато от желанията." : "Removed from your wishes.");
    });
  const doBuy = (it: ShopItem) =>
    run(async () => {
      const r = await buyItemAction(it.id, it.price);
      setConfirm(null);
      if ("error" in r) {
        const msg: Record<string, string> = bg
          ? { no_coins: "Нямаш достатъчно монети.", owned: "Вече го имаш.", unavailable: "Вече не се продава.", not_approved: "Профилът ти още не е одобрен.", login: "Влез в профила си.", price_changed: "Намалението свърши. Презареди страницата за новата цена." }
          : { no_coins: "Not enough coins.", owned: "You already have it.", unavailable: "No longer on sale.", not_approved: "Your profile is not approved yet.", login: "Log in first.", price_changed: "The sale has ended. Reload the page for the new price." };
        return flash(false, msg[r.error] ?? (bg ? "Нещо се обърка." : "Something went wrong."));
      }
      setCoins(r.coins);
      setOwned((o) => [...o, it.id]);
      setBoom((b) => b + 1);
      flash(true, bg ? `Твое е! 🎉 ${it.name}` : `It's yours! 🎉 ${it.name}`);
      doEquip(it.kind, it.id);
    });

  const isEquipped = (it: { id: string; kind: Slot }) => equip[it.kind] === it.id;
  const tabInfo = TABS.find((x) => x.slot === tab);
  const adminSet = isAdmin && items.some((i) => i.season === "admin");
  const wearing = SLOTS.every((s) => equip[s] === ADMIN_SET[s]);
  const doSet = (on: boolean) =>
    run(async () => {
      for (const s of SLOTS) {
        const r = await equipAction(s, on ? (ADMIN_SET[s] ?? null) : null).catch(() => ({ error: "generic" as const }));
        if ("error" in r) {
          router.refresh();
          return flash(false, bg ? "Не стана докрай. Опитай пак." : "Not everything was applied. Try again.");
        }
        setEquip((e) => ({ ...e, [s]: on ? (ADMIN_SET[s] ?? null) : null }));
      }
      setTryOn({});
      flash(true, on ? (bg ? "Комплектът е сложен ✔" : "The set is on ✔") : bg ? "Свалено." : "Removed.");
      router.refresh();
    });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      {boom > 0 && <Confetti key={boom} fire />}

      {/* Горе: магазин + монети */}
      <div className="relative overflow-hidden rounded-card bg-sea-500 p-6 text-white sm:p-8">
        <div className="pointer-events-none absolute bottom-0 right-72 hidden w-64 opacity-20 lg:block">
          <BusSilhouette kind="18m" color="#ADD8F0" className="w-full" />
        </div>
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{bg ? "Магазин" : "Shop"}</h1>
            <p className="mt-2 max-w-md text-white/90">
              {bg
                ? "Направи профила си уникален. Монетите идват от точките ти – като харчиш, рангът и мястото ти в класациите НЕ падат."
                : "Make your profile unique. Coins come from your points – spending them does NOT lower your rank."}
            </p>
          </div>
          <div className="flex flex-col items-start gap-3 sm:items-end">
          <div className="sm:text-right">
            <p className="text-sm text-white/85">{bg ? "Твоите монети" : "Your coins"}</p>
            <p className="num text-5xl leading-none text-amber-300">
              <Coins value={coins} />
            </p>
          </div>
          <DailyChest
            opened={chestOpened}
            lang={lang}
            itemName={(id) => items.find((x) => x.id === id)?.name ?? id}
            onPrize={(total, c, item) => {
              setCoins(total);
              if (item) setOwned((o) => [...o, item]);
              setBoom((b) => b + 1);
              flash(true, bg ? `📦 +${c} монети${item ? " и подарък!" : "!"}` : `📦 +${c} coins${item ? " and a gift!" : "!"}`);
            }}
          />
          <button type="button" onClick={() => setHelp(true)} className="rounded-full bg-white px-4 py-2 text-sm font-bold text-sea-700 shadow-card transition hover:-translate-y-0.5">
            ❓ {bg ? "Как работи магазинът?" : "How does the shop work?"}
          </button>
          </div>
        </div>
      </div>

      {isAdmin && (
        <p className="rounded-card bg-sand p-4 text-sm font-semibold text-amber-900">
          👑 {bg ? "Ти си админ – всичко в магазина е безплатно за теб. Натисни „Сложи“ на каквото искаш." : "You are an admin – everything in the shop is free for you. Just press “Equip”."}
        </p>
      )}

      {!ready && (
        <p className="rounded-card border border-amber-300 bg-amber-50 p-4 text-sm">{bg ? "Магазинът се подготвя – опитай след малко." : "The shop is getting ready – try again soon."}</p>
      )}

      {onSale.length > 0 && (
        <p className="rounded-card bg-scrapped/10 p-4 text-sm font-semibold text-ink">
          🏷 {bg ? `Намаление до -${Math.max(...onSale.map((i) => i.sale!.percent))}%: ${onSale.length} ${onSale.length === 1 ? "предмет" : "предмета"}` : `Sale up to -${Math.max(...onSale.map((i) => i.sale!.percent))}%: ${onSale.length} ${onSale.length === 1 ? "item" : "items"}`}
          {saleEnds.length === 1 && <span className="font-normal"> · {bg ? "до" : "until"} {lastDay(saleEnds[0])}</span>}
        </p>
      )}

      <PromoCode
        lang={lang}
        onPrize={(total, c) => {
          setCoins(total);
          setBoom((b) => b + 1);
          flash(true, bg ? `🎟 +${c} ${c === 1 ? "монета" : "монети"}!` : `🎟 +${c} ${c === 1 ? "coin" : "coins"}!`);
        }}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        {/* Преглед на профила – как изглеждаш с избраното */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className={`relative overflow-hidden rounded-[1.4rem] ${look.bg ? "p-3" : ""}`}>
          {look.bg && <span key={look.bg} className={`${bgClass(look.bg)} absolute inset-0 !opacity-100`} />}
          <div className="relative overflow-hidden rounded-card border border-line bg-surface shadow-card">
            <div className="relative h-28 overflow-hidden bg-gradient-to-r from-sea-500 to-sea-700">
              {me.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={me.cover} alt="" className="absolute inset-0 size-full object-cover" />
              ) : (
                <div className="absolute bottom-2 right-4 w-40 opacity-40">
                  <BusSilhouette kind="18m" color="#ADD8F0" className="w-full" />
                </div>
              )}
              {look.cover && <span key={look.cover} className={coverClass(look.cover)} />}
            </div>
            <div className="px-5 pb-5">
              <div className="-mt-12 mb-2">
                <Avatar url={me.avatar} name={me.name} frame={look.frame} />
              </div>
              <p className="font-display text-2xl font-extrabold leading-tight">
                <span className={nameClass(look.name)}>{me.name}</span>
                {look.badge && <span className="ml-1">{BADGE_EMOJI[look.badge]}</span>}
              </p>
              {look.title && <p className="text-sm font-semibold text-muted">{titleText(look.title, lang)}</p>}
            </div>
          </div>
          </div>
          <p className="mt-2 text-center text-xs text-muted">
            {Object.values(tryOn).some(Boolean)
              ? bg ? "👀 Пробваш – натисни „Купи“ или „Сложи“, за да остане." : "👀 Trying on – buy or equip to keep it."
              : bg ? "Така те виждат другите в сайта." : "This is how others see you."}
          </p>
          {Object.values(tryOn).some(Boolean) && (
            <button type="button" onClick={() => setTryOn({})} className="mx-auto mt-1 block text-xs font-semibold text-sea-600 hover:underline">
              ↺ {bg ? "Върни както беше" : "Reset"}
            </button>
          )}
        </aside>

        <section className="min-w-0 space-y-4">
          {/* Раздели */}
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {adminSet && (
              <button
                type="button"
                onClick={() => setTab("admin")}
                className={`flex shrink-0 items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-bold transition ${tab === "admin" ? "border-[#0F1B26] bg-[#0F1B26] text-[#ffb000]" : "border-line bg-surface hover:border-sea-300"}`}
              >
                <span className="text-lg">🎧</span>
                {bg ? "Диспечерската" : "Dispatch room"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab("wish")}
              className={`order-last flex shrink-0 items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-bold transition ${tab === "wish" ? "border-sea-500 bg-sea-500 text-white" : "border-line bg-surface hover:border-sea-300"}`}
            >
              <span className="text-lg">💝</span>
              {bg ? "Желания" : "Wishes"}
            </button>
            {TABS.map((x) => (
              <button
                key={x.slot}
                type="button"
                onClick={() => setTab(x.slot)}
                className={`flex shrink-0 items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-bold transition ${
                  tab === x.slot ? "border-sea-500 bg-sea-500 text-white shadow-[0_8px_20px_-8px_rgba(11,111,164,0.7)]" : "border-line bg-surface hover:border-sea-300"
                }`}
              >
                <span className="text-lg">{x.icon}</span>
                {bg ? x.bg : x.en}
                {equip[x.slot] && <span className={`size-2 rounded-full ${tab === x.slot ? "bg-white" : "bg-run"}`} />}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">{tabInfo ? (bg ? tabInfo.hintBg : tabInfo.hintEn) : tab === "wish" ? (bg ? "Желанията се виждат от другите спотъри, за да знаят какво да ти подарят." : "Other spotters see your wishes, so they know what to gift you.") : bg ? "Само за админи. Спотърите го виждат по профила ти, но не могат да го купят." : "For admins only. Spotters see it on your profile but cannot buy it."}</p>
            {tab === "admin" && (
              <span className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setTryOn(ADMIN_SET)} className="min-h-11 rounded-xl border border-line px-4 text-sm font-bold hover:border-sea-300">{bg ? "Пробвай комплекта" : "Try the set"}</button>
                <button type="button" disabled={pending} onClick={() => doSet(!wearing)} className="min-h-11 rounded-xl bg-sea-500 px-4 text-sm font-bold text-white hover:bg-sea-600 disabled:opacity-60">
                  {pending ? "…" : wearing ? (bg ? "Свали комплекта" : "Remove the set") : bg ? "Сложи комплекта" : "Wear the set"}
                </button>
              </span>
            )}
            {tab !== "admin" && tab !== "wish" && equip[tab] && (
              <button type="button" disabled={pending} onClick={() => doEquip(tab, null)} className="text-sm font-semibold text-scrapped hover:underline">
                ✕ {bg ? "Свали сложеното" : "Remove equipped"}
              </button>
            )}
          </div>

          {/* Заслужени титли */}
          {tab === "title" && (
            <div className="rounded-card bg-canvas p-4">
              <p className="font-display text-lg font-bold">🏅 {bg ? "Заслужени титли" : "Earned titles"}</p>
              <p className="text-xs text-muted">{bg ? "Не се купуват – отключваш ги с това, което правиш. Безплатни са." : "Not for sale – you unlock them by what you do. Free."}</p>
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {earned.map((e) => {
                  const done = e.progress >= e.goal;
                  const on = equip.title === e.id;
                  return (
                    <li key={e.id}>
                      <button
                        type="button"
                        disabled={!done || pending}
                        onMouseEnter={() => done && setTryOn((x) => ({ ...x, title: e.id }))}
                        onClick={() => done && (on ? doEquip("title", null) : doEquip("title", e.id))}
                        className={`w-full rounded-xl border p-3 text-left transition ${done ? "border-amber-300 bg-surface hover:-translate-y-0.5 hover:shadow-card" : "cursor-default border-line bg-canvas opacity-80"} ${on ? "ring-2 ring-run" : ""}`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <b className={done ? "" : "text-muted"}>{done ? "" : "🔒 "}{titleText(e.id, lang)}</b>
                          {on ? <span className="text-xs font-bold text-run">✔ {bg ? "Сложена" : "On"}</span> : done ? <span className="text-xs font-bold text-sea-600">{bg ? "Сложи" : "Equip"}</span> : null}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">{bg ? EARNED_HOW[e.id]?.bg : EARNED_HOW[e.id]?.en}</span>
                        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-line">
                          <span className={`block h-full rounded-full ${done ? "bg-amber-400" : "bg-sea-400"}`} style={{ width: `${Math.min(100, (e.progress / e.goal) * 100)}%` }} />
                        </span>
                        <span className="mt-0.5 block text-right text-[11px] text-muted">{e.progress} / {e.goal}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {unlocked.length === 0 && <p className="mt-2 text-xs text-muted">{bg ? "Още нямаш отключени – продължавай да снимаш! 📸" : "None unlocked yet – keep shooting! 📸"}</p>}
              <p className="mt-4 font-display text-lg font-bold">🛍 {bg ? "Титли за монети" : "Titles for coins"}</p>
            </div>
          )}

          {/* 💝 Моите желания и на другите */}
          {tab === "wish" && (
            <div className="space-y-4">
              {!isAdmin && (
                <div className="rounded-card border border-line bg-surface p-4">
                  <h2 className="font-display text-lg font-bold">{bg ? "Моите желания" : "My wishes"}</h2>
                  {wished.length === 0 ? (
                    <p className="mt-1 text-sm text-muted">{bg ? "Още нямаш. Натисни „♡ Искам го“ под предмет в магазина." : "None yet. Tap “♡ I want it” under an item in the shop."}</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-line text-sm">
                      {wished.map((it) => (
                        <li key={it.id} className="flex items-center justify-between gap-3 py-2">
                          <span className="min-w-0"><b>{itemName(it)}</b> <span className="num whitespace-nowrap text-muted">🪙 {it.price}</span></span>
                          <button type="button" disabled={pending} onClick={() => doWish(it)} className="min-h-11 shrink-0 px-2 font-semibold text-scrapped">{bg ? "Махни" : "Remove"}</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <div className="rounded-card border border-line bg-surface p-4">
                <h2 className="font-display text-lg font-bold">{bg ? "Какво искат другите" : "What others want"}</h2>
                {others.length === 0 ? (
                  <p className="mt-1 text-sm text-muted">{bg ? "Още никой не си е пожелал нищо." : "Nobody has made a wish yet."}</p>
                ) : (
                  <ul className="mt-2 divide-y divide-line text-sm">
                    {others.map(({ s, list: want }) => (
                      <li key={s.id} className="py-3">
                        <b>{s.name}</b>
                        <ul>
                          {want.map((it) => (
                            <li key={it.id} className="flex items-center justify-between gap-3">
                              <span className="min-w-0">{itemName(it)} <span className="num whitespace-nowrap text-muted">🪙 {it.price}</span></span>
                              {(it.available || isAdmin) && (
                                <button type="button" onClick={() => (setGiftTo(s), setGift(it))} className="min-h-11 shrink-0 px-2 font-semibold text-sea-600">🎁 {bg ? "Подари" : "Gift"}</button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Предметите */}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {list.map((it) => {
              const mine = isAdmin || owned.includes(it.id);
              const on = isEquipped(it);
              const R = RARITY_UI[it.rarity];
              const can = coins >= it.price;
              return (
                <li key={it.id}>
                  <div
                    onMouseEnter={() => setTryOn((x) => ({ ...x, [it.kind]: it.id }))}
                    onClick={() => setTryOn((x) => ({ ...x, [it.kind]: it.id }))}
                    className={`group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border-2 bg-surface p-3 transition duration-200 hover:-translate-y-1 hover:shadow-lift ${R.ring} ${on ? "ring-2 ring-run ring-offset-2" : ""} ${!it.available && !mine ? "opacity-60" : ""}`}
                  >
                    {it.rarity === "legendary" && <span className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-amber-200/25 to-transparent opacity-0 transition duration-500 group-hover:opacity-100" />}
                    <div className="flex items-center justify-between gap-1">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${it.season === "admin" ? "bg-[#0F1B26] text-[#ffb000]" : R.chip}`}>{it.season === "admin" ? (bg ? "Админ" : "Admin") : bg ? R.bg : R.en}</span>
                      {it.sale && it.available && <span className="rounded-full bg-[#B42318] px-2 py-0.5 text-[11px] font-bold text-white">-{it.sale.percent}%</span>}
                      {!it.sale && it.season && it.until && <span className="text-[10px] font-bold text-red-600">🎄 {bg ? "до" : "until"} {fmtUntil(it.until)}</span>}
                    </div>
                    <div className="my-3 grid min-h-20 place-items-center">
                      <ItemVisual it={it} me={me} />
                    </div>
                    <p className="text-center text-sm font-bold">{it.kind === "badge" ? `${bg ? "Значка" : "Badge"} ${it.name}` : it.kind === "title" ? (bg ? "Титла" : "Title") : it.name}</p>
                    <div className="mt-auto pt-3">
                      {on ? (
                        <button type="button" disabled={pending} onClick={(e) => (e.stopPropagation(), doEquip(it.kind, null))} className="w-full rounded-xl bg-run/10 py-2 text-sm font-bold text-run">
                          ✔ {bg ? "Сложено" : "Equipped"}
                        </button>
                      ) : mine ? (
                        <button type="button" disabled={pending} onClick={(e) => (e.stopPropagation(), doEquip(it.kind, it.id))} className="w-full rounded-xl bg-sea-500 py-2 text-sm font-bold text-white hover:bg-sea-600">
                          {bg ? "Сложи" : "Equip"}
                        </button>
                      ) : !it.available ? (
                        <span className="block w-full rounded-xl bg-canvas py-2 text-center text-sm font-semibold text-muted">{bg ? "Не се продава сега" : "Not on sale"}</span>
                      ) : (
                        <button
                          type="button"
                          disabled={pending || !can}
                          onClick={(e) => (e.stopPropagation(), setConfirm(it))}
                          className={`w-full rounded-xl py-2 text-sm font-bold transition ${can ? "bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-[0_8px_18px_-10px_rgba(234,88,12,0.9)] hover:brightness-105" : "bg-canvas text-muted"}`}
                        >
                          🪙 {it.sale && <s className="mr-1 font-semibold opacity-75">{it.sale.old.toLocaleString("bg-BG")}</s>}{it.price.toLocaleString("bg-BG")}
                          {!can && <span className="block text-[10px] font-semibold">{bg ? `липсват ${it.price - coins}` : `${it.price - coins} short`}</span>}
                        </button>
                      )}
                      {!mine && it.price > 0 && (
                        <button type="button" disabled={pending} aria-pressed={wishes.includes(it.id)} onClick={(e) => (e.stopPropagation(), doWish(it))} className="mt-1.5 min-h-9 w-full rounded-lg text-xs font-bold text-muted hover:bg-canvas">
                          {wishes.includes(it.id) ? (bg ? "💝 В желанията" : "💝 In your wishes") : bg ? "♡ Искам го" : "♡ I want it"}
                        </button>
                      )}
                      {(it.available || (isAdmin && it.season !== "admin")) && it.price > 0 && spotters.length > 0 && (
                        <button type="button" onClick={(e) => (e.stopPropagation(), setGiftTo(null), setGift(it))} className="mt-1.5 w-full rounded-lg py-1 text-xs font-bold text-pink-600 hover:bg-pink-50">
                          🎁 {bg ? "Подари на някого" : "Gift to someone"}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* Потвърждение на покупка */}
      {confirm && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" onClick={() => !pending && setConfirm(null)}>
          <div className="w-full max-w-sm overflow-hidden rounded-[1.6rem] bg-surface text-center shadow-lift" onClick={(e) => e.stopPropagation()}>
            <div className="bg-sea-500 px-6 py-6 text-white">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">{bg ? RARITY_UI[confirm.rarity].bg : RARITY_UI[confirm.rarity].en}</p>
              <div className="my-3 grid place-items-center">
                <ItemVisual it={confirm} me={me} />
              </div>
              <h2 className="font-display text-xl font-extrabold">{confirm.kind === "title" ? titleText(confirm.id, lang) : confirm.name}</h2>
            </div>
            <div className="p-6">
              <p className="text-sm">
                {bg ? "Ще похарчиш" : "You will spend"} <b className="text-amber-700">🪙 {confirm.price}</b>. {bg ? "Остават ти" : "You will have"} <b>🪙 {coins - confirm.price}</b>.
              </p>
              <p className="mt-1 text-xs text-muted">{bg ? "Остава твое завинаги. Рангът ти не се променя." : "Yours forever. Your rank does not change."}</p>
              <button type="button" disabled={pending} onClick={() => doBuy(confirm)} className="mt-4 w-full rounded-xl bg-[#E8A72B] py-3 font-bold text-[#0F1B26] disabled:opacity-60">
                {pending ? "…" : bg ? "Купи и сложи" : "Buy and equip"}
              </button>
              <button type="button" disabled={pending} onClick={() => setConfirm(null)} className="mt-2 w-full rounded-xl py-2 text-sm font-semibold text-muted hover:bg-canvas">
                {bg ? "Отказ" : "Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {help && <Guide lang={lang} onClose={() => setHelp(false)} />}
      {gift && (
        <GiftModal
          item={{ id: gift.id, name: gift.kind === "title" ? titleText(gift.id, lang) : gift.name, price: gift.price }}
          spotters={spotters}
          coins={coins}
          lang={lang}
          free={isAdmin}
          wishers={startWishes.filter((w) => w.item === gift.id).map((w) => w.uid)}
          start={giftTo}
          onClose={() => setGift(null)}
          onDone={(c, to) => {
            setCoins(c);
            setGift(null);
            setBoom((b) => b + 1);
            flash(true, bg ? `🎁 Подари го на ${to}!` : `🎁 Gifted to ${to}!`);
          }}
        />
      )}

      {toast && (
        <div className={`fixed bottom-24 left-1/2 z-[80] -translate-x-1/2 rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-lift lg:bottom-8 ${toast.ok ? "bg-run" : "bg-scrapped"}`}>{toast.t}</div>
      )}
    </div>
  );
}

/** Инструкции: монети, как се печелят точки, как се купува и слага */
function Guide({ lang, onClose }: { lang: string; onClose: () => void }) {
  const L = lang === "en" ? "en" : "bg";
  const [tab, setTab] = useState<"shop" | "earn">("shop");
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[75] grid place-items-center bg-black/50 p-3 sm:p-6" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[1.6rem] bg-surface shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 bg-sea-500 px-5 py-4 text-white">
          <h2 className="font-display text-xl font-extrabold">📖 {L === "bg" ? "Как работи магазинът" : "How the shop works"}</h2>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-white/15 text-lg hover:bg-white/25" aria-label={L === "bg" ? "Затвори" : "Close"}>
            ✕
          </button>
        </div>
        <div className="flex gap-2 border-b border-line px-5 pt-3">
          {([
            ["shop", L === "bg" ? "🛍 Магазинът" : "🛍 The shop"],
            ["earn", L === "bg" ? "⭐ Как се печелят точки" : "⭐ How to earn points"],
          ] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 pb-2 text-sm font-bold ${tab === k ? "border-sea-500 text-sea-700" : "border-transparent text-muted"}`}>
              {l}
            </button>
          ))}
        </div>
        <div className="overflow-y-auto p-5">
          {tab === "shop" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {GUIDE[L].map((b) => (
                <section key={b.title} className="rounded-2xl border border-line bg-canvas p-4">
                  <h3 className="font-display font-bold">
                    {b.icon} {b.title}
                  </h3>
                  <ul className="mt-1.5 space-y-1 text-sm leading-relaxed">
                    {b.lines.map((x) => (
                      <li key={x} className="flex gap-2">
                        <span className="text-sea-500">•</span>
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <div>
              <p className="mb-3 text-sm text-muted">{L === "bg" ? "Всяка спечелена точка е и монета 🪙 за магазина." : "Every point you earn is also a coin 🪙."}</p>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
                {EARN[L].map((r) => (
                  <li key={r.what} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <span>{r.what}</span>
                    <b className="shrink-0 rounded-full bg-run/10 px-2.5 py-0.5 text-run">{r.pts}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
