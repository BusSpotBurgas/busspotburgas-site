import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminCoins } from "@/components/AdminCoins";
import { AdminShopTools } from "@/components/AdminShopTools";
import { allRows } from "@/lib/all-rows";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { isoNow, sofiaDay } from "@/lib/photo-shared";
import { RARITY_UI, titleText, type Rarity } from "@/lib/shop";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminShopPage({ params }: PageProps<"/[lang]/admin/shop">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-8" />}>
      <Stats lang={lang} />
    </Suspense>
  );
}

const KIND: Record<string, string> = { frame: "🖼 Рамка", name: "✍️ Име", cover: "🌌 Корица", title: "🏷 Титла", badge: "✨ Значка", bg: "🖼 Фон" };
const when = (iso: string) => new Date(iso).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Card({ icon, n, l }: { icon: string; n: string | number; l: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-4 shadow-card">
      <p className="text-2xl">{icon}</p>
      <p className="num font-display text-2xl font-extrabold">{n}</p>
      <p className="text-xs text-muted">{l}</p>
    </div>
  );
}

async function Stats({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/shop`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const db = await createSessionClient();
  const [itemsQ, owned, giftsQ, chests, equipQ, peopleQ, balances, manualQ, codesQ, salesQ, wishes] = await Promise.all([
    db.from("shop_items").select("id,kind,name_bg,price,rarity,season,active").order("sort"),
    allRows<{ user_id: string; item_id: string; price: number; bought_at: string }>((a, b) =>
      db.from("shop_owned").select("user_id,item_id,price,bought_at").order("bought_at", { ascending: false }).order("user_id").order("item_id").range(a, b)
    ),
    db.from("shop_gifts").select("from_user,to_user,item_id,price,note,created_at").order("created_at", { ascending: false }).limit(1000),
    allRows<{ user_id: string; amount: number; item_id: string | null; created_at: string }>((a, b) =>
      db.from("coin_bonus").select("user_id,amount,item_id,created_at").like("ref", "chest:%").order("created_at", { ascending: false }).order("user_id").order("ref").range(a, b)
    ),
    db.from("profiles").select("equip_frame,equip_name,equip_cover,equip_title,equip_badge,equip_bg").limit(5000),
    db.from("profiles").select("id,display_name,approved,role").not("display_name", "is", null).limit(5000),
    allRows<{ user_id: string; coins: number }>((a, b) => db.rpc("admin_coin_balances").range(a, b)),
    db.from("coin_bonus").select("user_id,amount,by_admin,note,created_at").like("ref", "admin:%").order("created_at", { ascending: false }).limit(15),
    db.from("promo_codes").select("code,amount,max_uses,used,ends_at").order("created_at", { ascending: false }).limit(20),
    db.from("shop_sales").select("id,item_ids,percent,starts_at,ends_at,announce,announced_at").gt("ends_at", isoNow()).order("starts_at").limit(50),
    allRows<{ user_id: string; item_id: string }>((a, b) => db.from("shop_wishes").select("user_id,item_id").order("user_id").order("item_id").range(a, b)),
  ]);
  const items = new Map(((itemsQ.data ?? []) as { id: string; kind: string; name_bg: string; price: number; rarity: Rarity; season: string | null; active: boolean }[]).map((i) => [i.id, i]));
  const name = new Map(((peopleQ.data ?? []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
  const gifts = (giftsQ.data ?? []) as { from_user: string | null; to_user: string; item_id: string; price: number; note: string | null; created_at: string }[];
  const label = (id: string) => (items.get(id)?.kind === "title" ? titleText(id, "bg") : items.get(id)?.name_bg ?? id);

  const has = new Map<string, string[]>();
  for (const o of owned) has.set(o.user_id, [...(has.get(o.user_id) ?? []), o.item_id]);
  const people = balances
    .filter((b) => b.user_id !== user.id)
    .map((b) => ({ id: b.user_id, name: name.get(b.user_id) ?? "—", coins: b.coins, owned: has.get(b.user_id) ?? [], wishes: wishes.filter((w) => w.user_id === b.user_id).map((w) => w.item_id) }))
    .sort((a, b) => a.name.localeCompare(b.name, "bg"));
  const giftable = [...items.values()].filter((i) => i.active && i.season !== "admin").map((i) => ({ id: i.id, name: label(i.id), kind: KIND[i.kind] ?? i.kind, price: i.price }));
  const manual = (manualQ.data ?? []) as { user_id: string; amount: number; by_admin: string | null; note: string | null; created_at: string }[];

  const everyone = ((peopleQ.data ?? []) as { id: string; approved: boolean; role: string }[]).filter((p) => p.id !== user.id && (p.approved || p.role === "admin")).length;
  const now = Date.parse(isoNow());
  const last = (iso: string) => when(new Date(Date.parse(iso) - 1000).toISOString());
  const codes = ((codesQ.data ?? []) as { code: string; amount: number; max_uses: number | null; used: number; ends_at: string }[]).map((c) => ({
    code: c.code, amount: c.amount, max: c.max_uses, used: c.used, until: last(c.ends_at), on: Date.parse(c.ends_at) > now,
  }));
  const sales = ((salesQ.data ?? []) as { id: number; item_ids: string[] | null; percent: number; starts_at: string; ends_at: string; announce: boolean; announced_at: string | null }[]).map((s) => ({
    id: s.id,
    percent: s.percent,
    what: s.item_ids ? s.item_ids.map(label).join(", ") : "целият магазин",
    when: `${when(s.starts_at)} – ${last(s.ends_at)}`,
    state: Date.parse(s.starts_at) <= now ? ("now" as const) : ("soon" as const),
    told: s.announced_at ? `обявено ${when(s.announced_at)}` : s.announce ? "ще се обяви" : null,
  }));

  const bought = owned.filter((o) => o.price > 0);
  const spent = bought.reduce((s, o) => s + o.price, 0) + gifts.reduce((s, g) => s + g.price, 0);
  const chestCoins = chests.reduce((s, c) => s + c.amount, 0);

  // Колко пъти е взет всеки предмет (купен, подарен или от сандъче) и колко го носят сега
  const taken = new Map<string, number>();
  for (const o of owned) taken.set(o.item_id, (taken.get(o.item_id) ?? 0) + 1);
  const wearing = new Map<string, number>();
  for (const p of (equipQ.data ?? []) as Record<string, string | null>[]) for (const v of Object.values(p)) if (v) wearing.set(v, (wearing.get(v) ?? 0) + 1);
  const ranking = [...items.values()]
    .map((i) => ({ ...i, n: taken.get(i.id) ?? 0, on: wearing.get(i.id) ?? 0 }))
    .sort((a, b) => b.n - a.n || b.on - a.on || a.price - b.price);

  // Кой колко е похарчил
  const spender = new Map<string, number>();
  for (const o of bought) spender.set(o.user_id, (spender.get(o.user_id) ?? 0) + o.price);
  for (const g of gifts) if (g.from_user) spender.set(g.from_user, (spender.get(g.from_user) ?? 0) + g.price);
  const top = [...spender.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);



  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">🛍 Магазин</h1>
      <AdminCoins people={people} items={giftable} />
      <AdminShopTools items={giftable} count={everyone} codes={codes} sales={sales} today={sofiaDay()} />
      {manual.length > 0 && (
        <section className="rounded-card border border-line bg-surface p-5 shadow-card">
          <h2 className="mb-2 font-display text-lg font-bold">Последно дадени и махнати монети</h2>
          <ul className="divide-y divide-line text-sm">
            {manual.map((m, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-x-3 py-1.5">
                <span>
                  <b>{name.get(m.user_id) ?? "—"}</b> <span className={`num font-bold ${m.amount < 0 ? "text-scrapped" : "text-run"}`}>{m.amount > 0 ? "+" : "−"}{Math.abs(m.amount)}</span>
                  {m.note && <span className="text-muted"> „{m.note}“</span>}
                </span>
                <span className="text-xs text-muted">{(m.by_admin && name.get(m.by_admin)) || "—"} · {when(m.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card icon="🛒" n={bought.length} l="купени предмета" />
        <Card icon="🪙" n={spent.toLocaleString("bg-BG")} l="похарчени монети" />
        <Card icon="🎁" n={gifts.length} l="подаръка" />
        <Card icon="📦" n={chests.length} l={`отворени сандъчета · ${chestCoins} монети`} />
      </div>

      <section className="rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 className="mb-3 font-display text-lg font-bold">📈 Кое се взима най-много</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-1 pr-2">Предмет</th>
                <th className="py-1 pr-2">Вид</th>
                <th className="py-1 pr-2">Рядкост</th>
                <th className="py-1 pr-2 text-right">Цена</th>
                <th className="py-1 pr-2 text-right">Взет</th>
                <th className="py-1 text-right">Носят го</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ranking.map((r) => (
                <tr key={r.id} className={r.n === 0 ? "text-muted" : ""}>
                  <td className="py-1.5 pr-2 font-semibold">{label(r.id)}</td>
                  <td className="py-1.5 pr-2">{KIND[r.kind] ?? r.kind}</td>
                  <td className="py-1.5 pr-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${RARITY_UI[r.rarity].chip}`}>{RARITY_UI[r.rarity].bg}</span>
                  </td>
                  <td className="py-1.5 pr-2 text-right">{r.price}</td>
                  <td className="py-1.5 pr-2 text-right font-bold">{r.n}</td>
                  <td className="py-1.5 text-right">{r.on}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-card border border-line bg-surface p-5 shadow-card">
          <h2 className="mb-2 font-display text-lg font-bold">🏅 Най-много похарчили</h2>
          {top.length === 0 ? (
            <p className="text-sm text-muted">Още никой не е купувал.</p>
          ) : (
            <ol className="space-y-1 text-sm">
              {top.map(([id, n], i) => (
                <li key={id} className="flex justify-between">
                  <span>
                    {i + 1}. <Link href={`/${lang}/spotter/${id}`} className="font-semibold hover:underline">{name.get(id) ?? "—"}</Link>
                  </span>
                  <b>🪙 {n}</b>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="rounded-card border border-line bg-surface p-5 shadow-card">
          <h2 className="mb-2 font-display text-lg font-bold">🎁 Последни подаръци</h2>
          {gifts.length === 0 ? (
            <p className="text-sm text-muted">Още няма подаръци.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {gifts.slice(0, 10).map((g, i) => (
                <li key={i}>
                  <b>{g.from_user ? name.get(g.from_user) ?? "—" : "—"}</b> → <b>{name.get(g.to_user) ?? "—"}</b>: {label(g.item_id)}
                  <span className="text-xs text-muted"> · {when(g.created_at)}</span>
                  {g.note && <span className="block text-xs italic text-muted">„{g.note}“</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-card border border-line bg-surface p-5 shadow-card">
        <h2 className="mb-2 font-display text-lg font-bold">🕒 Последни покупки</h2>
        {bought.length === 0 ? (
          <p className="text-sm text-muted">Още няма покупки.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {bought.slice(0, 25).map((o, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span>
                  <b>{name.get(o.user_id) ?? "—"}</b> купи <b>{label(o.item_id)}</b>
                </span>
                <span className="text-xs text-muted">
                  🪙 {o.price} · {when(o.bought_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
