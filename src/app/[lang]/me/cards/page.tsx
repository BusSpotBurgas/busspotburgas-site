import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CardDeck, TIER, type CardItem, type Tier } from "@/components/Cards";
import { NewCards } from "@/components/NewCards";
import { allRows } from "@/lib/all-rows";
import { requireUser } from "@/lib/auth";
import { ACTIVE_STATUSES, getFleet } from "@/lib/fleet";
import { hasLocale, type Locale } from "@/lib/i18n";
import { publicPhotoUrl } from "@/lib/photo-shared";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/cards">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "My cards" : "Моите карти", robots: { index: false } };
}

export default async function CardsPage({ params }: PageProps<"/[lang]/me/cards">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-8" />}>
      <Cards lang={lang} />
    </Suspense>
  );
}

/** Рядкост на картата – по същото правило като рядкостта на колата в сайта */
function tierOf(photos: number, days: number | null): Tier {
  if (photos <= 2 || (days ?? 0) > 90) return "legendary";
  if (photos <= 5 || (days ?? 0) > 30) return "rare";
  return "common";
}

const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();

async function Cards({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/me/cards`);
  const bg = lang !== "en";
  const db = await createSessionClient();
  const [fleet, mine] = await Promise.all([
    getFleet(),
    allRows<{ id: string; created_at: string; reviewed_at: string | null; vehicles: { fleet_number: string } | null }>((a, b) =>
      db.from("photos").select("id,created_at,reviewed_at,vehicles(fleet_number)").eq("user_id", user.id).eq("status", "approved").order("created_at", { ascending: false }).order("id").range(a, b)
    ),
  ]);
  // моята най-нова снимка на всяка кола – тя е картинката на картата
  const myPhoto = new Map<string, string>();
  const gained = new Map<string, string>(); // кога е одобрена първата ми снимка на колата
  for (const p of mine) {
    const f = p.vehicles?.fleet_number;
    if (!f) continue;
    if (!myPhoto.has(f)) myPhoto.set(f, p.id);
    const at = p.reviewed_at ?? p.created_at;
    if (!gained.has(f) || at < gained.get(f)!) gained.set(f, at);
  }
  const weekAgo = daysAgo(7);
  const models = new Map(fleet.models.map((m) => [m.id, m]));
  const cards: CardItem[] = fleet.vehicles
    .filter((v) => (ACTIVE_STATUSES as string[]).includes(v.status) || myPhoto.has(v.fleet_number))
    .map((v) => {
      const own = myPhoto.get(v.fleet_number);
      return {
        fleet: v.fleet_number,
        model: models.get(v.model_id)?.name ?? "",
        color: models.get(v.model_id)?.color ?? "#0B6FA4",
        tier: tierOf(v.photos, v.lastDays),
        cover: own ? publicPhotoUrl(own, "thumb") : null,
        mine: Boolean(own),
        photos: v.photos,
        fresh: (gained.get(v.fleet_number) ?? "") > weekAgo,
      };
    })
    .sort((a, b) => Number(b.mine) - Number(a.mine) || ["legendary", "rare", "common"].indexOf(a.tier) - ["legendary", "rare", "common"].indexOf(b.tier) || a.fleet.localeCompare(b.fleet));
  const have = cards.filter((c) => c.mine).length;
  const pct = cards.length ? Math.round((have / cards.length) * 100) : 0;
  const count = (t: Tier) => [cards.filter((c) => c.tier === t && c.mine).length, cards.filter((c) => c.tier === t).length];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <Link href={`/${lang}/me`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {bg ? "Моят профил" : "My profile"}
      </Link>
      <div className="rounded-card bg-gradient-to-br from-ink via-sea-700 to-sea-500 p-6 text-white shadow-card">
        <h1 className="font-display text-3xl font-extrabold">🃏 {bg ? "Моите колекционерски карти" : "My collectible cards"}</h1>
        <p className="mt-1 text-white/80">
          {bg
            ? "Всяка кола е карта. Снимаш я и одобрят снимката – картата е твоя. Колкото по-рядко се снима една кола, толкова по-ценна е картата."
            : "Every bus is a card. Photograph it and get it approved – the card is yours. The rarer a bus is photographed, the more valuable its card."}
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-6">
          <div>
            <p className="font-display text-4xl font-extrabold">
              {have}
              <span className="text-xl text-white/60"> / {cards.length}</span>
            </p>
            <div className="mt-1 h-2 w-48 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-amber-300" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-xs text-white/70">{pct}% {bg ? "от тестето" : "of the deck"}</p>
          </div>
          {(Object.keys(TIER) as Tier[]).map((t) => {
            const [a, b] = count(t);
            return (
              <div key={t} className="rounded-xl bg-white/10 px-3 py-2">
                <p className="text-sm font-semibold">
                  {TIER[t].icon} {bg ? TIER[t].bg : TIER[t].en}
                </p>
                <p className="font-display text-xl font-extrabold">
                  {a}
                  <span className="text-sm text-white/60"> / {b}</span>
                </p>
              </div>
            );
          })}
        </div>
      </div>
      <NewCards uid={user.id} cards={cards} lang={lang} />
      <CardDeck cards={cards} lang={lang} />
      <p className="text-xs text-muted">
        {bg
          ? "💎 Легендарна – до 2 снимки в сайта или не е снимана над 3 месеца · 🔮 Рядка – до 5 снимки или не е снимана над месец · 🃏 Обикновена – всички останали. Рядкостта се мени според снимките."
          : "Legendary – up to 2 photos or not photographed for 3+ months · Rare – up to 5 or 1+ month · Common – the rest. Rarity changes with the photos."}
      </p>
    </div>
  );
}
