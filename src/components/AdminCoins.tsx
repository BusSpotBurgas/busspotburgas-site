"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { adminCoinsAction, adminGiftAction } from "@/lib/shop-actions";

export type CoinPerson = { id: string; name: string; coins: number; owned: string[]; wishes: string[] };
export type GiftItem = { id: string; name: string; kind: string; price: number };

const ERR: Record<string, string> = {
  not_admin: "Само админ, влязъл с код, може да прави това.",
  self: "Не можеш на себе си.",
  no_user: "Няма такъв спотър.",
  no_coins: "Няма толкова монети. Махни по-малко.",
  bad_amount: "Напиши число от 1 до 100 000.",
  has_it: "Вече го има. Избери нещо друго.",
  unavailable: "Този предмет не може да се подари.",
};
const field = "w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-base outline-none focus:border-sea-400";
const coinsText = (n: number) => `${n.toLocaleString("bg-BG")} ${n === 1 ? "монета" : "монети"}`;

/** 🪙 Админът дава или маха монети и подарява предмети. Точките и рангът не се променят. */
export function AdminCoins({ people, items }: { people: CoinPerson[]; items: GiftItem[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [id, setId] = useState("");
  const [amount, setAmount] = useState("");
  const [item, setItem] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [pending, run] = useTransition();
  const to = people.find((p) => p.id === id);
  const n = /^\d{1,6}$/.test(amount.trim()) ? Number(amount) : 0;
  const s = q.trim().toLowerCase();
  const list = people.filter((p) => !s || p.name.toLowerCase().includes(s));
  const free = to ? items.filter((i) => !to.owned.includes(i.id)) : [];
  const kinds = [...new Set(free.map((i) => i.kind))];
  const wished = to ? free.filter((i) => to.wishes.includes(i.id)) : [];
  const gift = free.find((i) => i.id === item);

  const act = (question: string, what: () => Promise<{ ok: true; text: string } | { error: string }>) => {
    if (!confirm(question)) return;
    run(async () => {
      const r = await what().catch(() => ({ error: "generic" }));
      if ("error" in r) return setMsg({ ok: false, text: ERR[r.error] ?? "Нещо се обърка. Презареди страницата и виж дали е станало." });
      setMsg({ ok: true, text: r.text });
      setAmount("");
      setItem("");
      setNote("");
      router.refresh();
    });
  };
  const coins = (sign: 1 | -1) =>
    to &&
    act(sign > 0 ? `Да дам ${coinsText(n)} на ${to.name}?` : `Да махна ${coinsText(n)} от ${to.name}?`, async () => {
      const r = await adminCoinsAction(to.id, sign * n, note);
      return "error" in r ? r : { ok: true, text: `${sign > 0 ? "Дадени" : "Махнати"}: ${coinsText(n)}. ${to.name} вече има ${coinsText(r.coins)}.` };
    });

  return (
    <section className="space-y-4 rounded-card border border-line bg-surface p-5 shadow-card">
      <div>
        <h2 className="font-display text-lg font-bold">🪙 Монети и подаръци</h2>
        <p className="text-sm text-muted">Важат само за магазина. Точките, рангът и класациите не се променят. Спотърът получава известие.</p>
      </div>
      <p aria-live="polite" className={msg ? `rounded-xl border p-3 text-sm font-semibold ${msg.ok ? "border-run/40 bg-run/5 text-run" : "border-scrapped/30 bg-scrapped/5 text-scrapped"}` : "sr-only"}>{msg?.text}</p>

      {!to ? (
        <>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Търси спотър…" aria-label="Търси спотър" className={field} />
          <ul className="max-h-72 divide-y divide-line overflow-y-auto overscroll-contain rounded-xl border border-line">
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => (setId(p.id), setMsg(undefined))} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-canvas">
                  <span className="min-w-0 truncate font-semibold">{p.name}</span>
                  <span className="num shrink-0 text-sm text-muted">🪙 {p.coins.toLocaleString("bg-BG")}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="p-3 text-sm text-muted">Няма спотър с това име.</li>}
          </ul>
        </>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5">
            <span className="min-w-0">
              <b className="block truncate">{to.name}</b>
              <span className="text-sm text-muted">има {coinsText(to.coins)}</span>
            </span>
            <button type="button" disabled={pending} onClick={() => (setId(""), setItem(""), setMsg(undefined))} className="shrink-0 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-semibold">
              Смени
            </button>
          </div>

          <label className="block text-sm font-semibold">
            Бележка до спотъра (по желание)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className={`${field} mt-1 font-normal`} />
          </label>

          <div className="space-y-2">
            <label className="block text-sm font-semibold">
              Колко монети
              <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" maxLength={6} className={`${field} mt-1 font-normal`} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={pending || !n} onClick={() => coins(1)} className="rounded-xl bg-sea-500 py-2.5 font-bold text-white disabled:opacity-40">Дай</button>
              <button type="button" disabled={pending || !n || n > to.coins} onClick={() => coins(-1)} className="rounded-xl border border-scrapped/40 py-2.5 font-bold text-scrapped disabled:opacity-40">Махни</button>
            </div>
            {n > to.coins && <p className="text-xs text-muted">Можеш да махнеш най-много {coinsText(Math.max(0, to.coins))}.</p>}
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-semibold">
              Подари предмет безплатно
              <select value={item} onChange={(e) => setItem(e.target.value)} className={`${field} mt-1 font-normal`}>
                <option value="">Избери…</option>
                {wished.length > 0 && (
                  <optgroup label="💝 Това иска">
                    {wished.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.price})</option>)}
                  </optgroup>
                )}
                {kinds.map((k) => (
                  <optgroup key={k} label={k}>
                    {free.filter((i) => i.kind === k && !wished.includes(i)).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.price})</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={pending || !gift}
              onClick={() =>
                gift &&
                act(`Да подаря „${gift.name}“ на ${to.name}?`, async () => {
                  const r = await adminGiftAction(gift.id, to.id, note);
                  return "error" in r ? r : { ok: true, text: `Подарено: „${gift.name}“ на ${to.name}.` };
                })
              }
              className="w-full rounded-xl bg-sea-500 py-2.5 font-bold text-white disabled:opacity-40"
            >
              🎁 Подари
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
