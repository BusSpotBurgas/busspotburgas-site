"use client";

import { useMemo, useState, useTransition } from "react";
import { adminGiftAction, giftItemAction, openChestAction, redeemCodeAction } from "@/lib/shop-actions";

export type Spotter = { id: string; name: string; avatar: string | null };

/** 🎁 Подари предмет на друг спотър */
export function GiftModal({
  item,
  spotters,
  coins,
  lang,
  free = false,
  wishers = [],
  start = null,
  onClose,
  onDone,
}: {
  item: { id: string; name: string; price: number };
  spotters: Spotter[];
  coins: number;
  lang: string;
  /** подарък от админ: не струва монети */
  free?: boolean;
  /** кой го има в желанията си – излизат най-горе */
  wishers?: string[];
  /** избран предварително */
  start?: Spotter | null;
  onClose: () => void;
  onDone: (coins: number, to: string) => void;
}) {
  const bg = lang !== "en";
  const [q, setQ] = useState("");
  const [to, setTo] = useState<Spotter | null>(start);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string>();
  const [pending, run] = useTransition();
  const short = !free && coins < item.price;
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const found = s ? spotters.filter((x) => x.name.toLowerCase().includes(s)) : spotters;
    const want = found.filter((x) => wishers.includes(x.id));
    return [...want, ...found.filter((x) => !wishers.includes(x.id))].slice(0, Math.max(8, want.length));
  }, [q, spotters, wishers]);
  const ERR: Record<string, string> = bg
    ? { has_it: "Този спотър вече го има – избери нещо друго.", no_coins: "Нямаш достатъчно монети.", unavailable: "Вече не се продава.", self: "Не можеш да подариш на себе си.", not_approved: "Профилът ти още не е одобрен.", price_changed: "Намалението свърши и цената вече е друга. Презареди страницата." }
    : { has_it: "They already have it.", no_coins: "Not enough coins.", unavailable: "No longer on sale.", self: "You can't gift yourself.", not_approved: "Your profile is not approved yet.", price_changed: "The sale has ended and the price is different. Reload the page." };
  return (
    <div className="fixed inset-0 z-[72] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" onClick={() => !pending && onClose()}>
      <div className="w-full max-w-md overflow-hidden rounded-[1.6rem] bg-surface shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="bg-[#C2305F] px-5 py-4 text-white">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/80">🎁 {bg ? "Подарък" : "Gift"}</p>
          <h2 className="font-display text-xl font-extrabold">{item.name}</h2>
          <p className="text-sm text-white/85">{free ? (bg ? "безплатно, защото си админ" : "free, because you are an admin") : <>🪙 {item.price} · {bg ? "плащаш ти" : "you pay"}</>}</p>
        </div>
        <div className="space-y-3 p-5">
          {to ? (
            <div className="flex items-center justify-between rounded-xl border border-pink-400/50 bg-pink-400/15 px-3 py-2 text-ink">
              <span className="font-semibold">→ {to.name}</span>
              <button type="button" onClick={() => setTo(null)} className="text-sm font-semibold text-sea-600 hover:underline">
                {bg ? "Смени" : "Change"}
              </button>
            </div>
          ) : (
            <>
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={bg ? "На кого? Напиши име…" : "To whom? Type a name…"} className="w-full rounded-lg border border-line bg-canvas px-3 py-2" />
              <ul className="max-h-56 space-y-1 overflow-y-auto">
                {list.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => setTo(s)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-canvas">
                      {s.avatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.avatar} alt="" className="size-7 rounded-full object-cover" />
                      ) : (
                        <span className="grid size-7 place-items-center rounded-full bg-sea-100 text-xs font-bold text-sea-600">{s.name.charAt(0).toUpperCase()}</span>
                      )}
                      <span className="truncate text-sm font-semibold">{s.name}</span>
                      {wishers.includes(s.id) && <span className="ml-auto shrink-0 text-xs text-muted">💝 {bg ? "иска го" : "wants it"}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} rows={2} placeholder={bg ? "Бележка (по желание), напр. „Честит рожден ден!“" : "Note (optional)"} className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm" />
          {err && <p className="text-sm font-semibold text-scrapped">{err}</p>}
          <button
            type="button"
            disabled={!to || pending || short}
            onClick={() =>
              to &&
              run(async () => {
                const r: { ok: true; coins?: number } | { error: string } = free ? await adminGiftAction(item.id, to.id, note) : await giftItemAction(item.id, to.id, note, item.price);
                if ("error" in r) return setErr(ERR[r.error] ?? (bg ? "Нещо се обърка." : "Something went wrong."));
                onDone(r.coins ?? coins, to.name);
              })
            }
            className="w-full rounded-xl bg-[#C2305F] py-3 font-bold text-white disabled:opacity-50"
          >
            {pending ? "…" : free ? (bg ? "🎁 Подари безплатно" : "🎁 Gift for free") : short ? (bg ? `Липсват ${item.price - coins} монети` : `${item.price - coins} coins short`) : bg ? `Подари за 🪙 ${item.price}` : `Gift for 🪙 ${item.price}`}
          </button>
          <button type="button" disabled={pending} onClick={onClose} className="w-full rounded-xl py-2 text-sm font-semibold text-muted hover:bg-canvas">
            {bg ? "Отказ" : "Cancel"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 🎟 „Имаш код?“ */
export function PromoCode({ lang, onPrize }: { lang: string; onPrize: (total: number, coins: number) => void }) {
  const bg = lang !== "en";
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string>();
  const [pending, run] = useTransition();
  const ERR: Record<string, string> = bg
    ? { no_code: "Няма такъв код. Провери буквите.", used: "Вече си взел наградата от този код.", expired: "Кодът вече не важи.", finished: "Кодът свърши, други са били по-бързи.", slow: "Много грешни опити. Пробвай пак след час.", not_approved: "Профилът ти още не е одобрен.", login: "Влез в профила си." }
    : { no_code: "No such code. Check the letters.", used: "You have already used this code.", expired: "This code has expired.", finished: "This code has run out.", slow: "Too many wrong tries. Try again in an hour.", not_approved: "Your profile is not approved yet.", login: "Log in first." };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const r = await redeemCodeAction(code).catch(() => ({ error: "generic" }));
          if ("error" in r) return setErr(ERR[r.error] ?? (bg ? "Не стана. Опитай пак." : "Failed. Try again."));
          setErr(undefined);
          setCode("");
          onPrize(r.total, r.coins);
        });
      }}
      className="rounded-card border border-line bg-surface p-4 shadow-card"
    >
      <label htmlFor="promo" className="block text-sm font-semibold">🎟 {bg ? "Имаш код за награда?" : "Got a reward code?"}</label>
      <div className="mt-2 flex gap-2">
        <input id="promo" value={code} onChange={(e) => (setCode(e.target.value), setErr(undefined))} maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby="promo-err" className="min-w-0 flex-1 rounded-xl border border-line bg-canvas px-3 py-2.5 text-base uppercase outline-none focus:border-sea-400" />
        <button type="submit" disabled={pending || code.trim().length < 4} className="shrink-0 rounded-xl bg-sea-500 px-5 font-bold text-white disabled:opacity-40">{pending ? "…" : bg ? "Вземи" : "Claim"}</button>
      </div>
      <p id="promo-err" aria-live="polite" className={err ? "mt-2 text-sm font-semibold text-scrapped" : "sr-only"}>{err}</p>
    </form>
  );
}

/** 📦 Дневното сандъче – веднъж на ден, с анимация при отваряне */
export function DailyChest({
  opened: startOpened,
  lang,
  itemName,
  onPrize,
}: {
  opened: boolean;
  lang: string;
  itemName: (id: string) => string;
  onPrize: (total: number, coins: number, item: string | null) => void;
}) {
  const bg = lang !== "en";
  const [state, setState] = useState<"closed" | "shaking" | "open" | "done">(startOpened ? "done" : "closed");
  const [prize, setPrize] = useState<{ coins: number; item: string | null } | null>(null);
  const [err, setErr] = useState<string>();
  const [, run] = useTransition();
  const open = () => {
    if (state !== "closed") return;
    setErr(undefined);
    setState("shaking");
    run(async () => {
      const [r] = await Promise.all([openChestAction(), new Promise((res) => setTimeout(res, 1100))]);
      if ("error" in r) {
        // вече отворено днес → „утре“; друга грешка → може пак
        if (r.error === "opened") return setState("done");
        setErr(r.error === "not_approved" ? (bg ? "Профилът ти още не е одобрен." : "Your profile is not approved yet.") : bg ? "Не стана – опитай пак." : "Failed – try again.");
        return setState("closed");
      }
      setPrize({ coins: r.coins, item: r.item });
      setState("open");
      onPrize(r.total, r.coins, r.item);
    });
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/10 p-3 ring-1 ring-white/20 backdrop-blur">
      <button
        type="button"
        onClick={open}
        disabled={state !== "closed"}
        aria-label={bg ? "Отвори сандъчето" : "Open the chest"}
        className={`relative grid size-16 shrink-0 place-items-center rounded-2xl text-4xl transition ${
          state === "closed" ? "cursor-pointer bg-gradient-to-br from-amber-300 to-orange-500 shadow-[0_0_24px_rgba(251,191,36,0.6)] hover:scale-105" : "bg-white/15"
        } ${state === "shaking" ? "animate-[chest-shake_0.25s_ease-in-out_infinite]" : ""}`}
      >
        <span className={state === "open" ? "animate-[chest-pop_0.5s_ease-out]" : ""}>{state === "open" || state === "done" ? "🎉" : "📦"}</span>
        {state === "closed" && <span className="absolute -right-1 -top-1 size-4 animate-ping rounded-full bg-amber-300" />}
      </button>
      <div className="min-w-0 text-left">
        <p className="text-xs font-bold uppercase tracking-wider text-amber-300">{bg ? "Дневно сандъче" : "Daily chest"}</p>
        {state === "closed" && <p className="text-sm font-semibold">{err ?? (bg ? "Натисни, за да го отвориш!" : "Tap to open!")}</p>}
        {state === "shaking" && <p className="text-sm font-semibold">{bg ? "Отваря се…" : "Opening…"}</p>}
        {state === "open" && prize && (
          <p className="text-sm font-semibold">
            +{prize.coins} 🪙{prize.item && <> · 🎁 {itemName(prize.item)}!</>}
          </p>
        )}
        {state === "done" && <p className="text-sm text-white/75">{bg ? "Утре има ново 🙂" : "Come back tomorrow 🙂"}</p>}
      </div>
    </div>
  );
}
