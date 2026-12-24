"use client";

import { useEffect, useRef, useState } from "react";
import { addSeenCards, useSeenCards } from "@/lib/seen-cards";
import { TIER, type CardItem } from "@/lib/card-tiers";
import { CardFace } from "./Cards";

const AT_ONCE = 10;
const ORDER = { common: 0, rare: 1, legendary: 2 } as const;

/** Колко нови карти чакат – кръгче до „Моите карти“ в профила. */
export function NewCardsBadge({ uid, collected, lang }: { uid: string; collected: string[]; lang: string }) {
  const seen = useSeenCards(uid);
  const n = seen ? collected.filter((f) => !seen.includes(f)).length : 0;
  if (!n) return null;
  return <span className="ml-1.5 rounded-full bg-scrapped px-1.5 py-0.5 text-xs font-bold text-white">{n} {lang === "en" ? "new" : n === 1 ? "нова" : "нови"}</span>;
}

/** „Имаш нови карти“ + отварянето им една по една. */
export function NewCards({ uid, cards, lang }: { uid: string; cards: CardItem[]; lang: string }) {
  const bg = lang !== "en";
  const seen = useSeenCards(uid);
  const [deck, setDeck] = useState<CardItem[] | null>(null);
  const mine = cards.filter((c) => c.mine);

  // Първо идване на това устройство: старите карти се броят за видени, остават тези от последната седмица
  useEffect(() => {
    if (seen === null) addSeenCards(uid, cards.filter((c) => c.mine && !c.fresh).map((c) => c.fleet));
  }, [seen, uid, cards]);

  const fresh = seen ? mine.filter((c) => !seen.includes(c.fleet)) : [];
  // най-ценната остава за накрая
  const open = () => setDeck(fresh.toSorted((a, b) => ORDER[a.tier] - ORDER[b.tier]).slice(-AT_ONCE));

  return (
    <>
      {fresh.length > 0 && (
        <button type="button" onClick={open} className="flex w-full items-center gap-4 rounded-card bg-sea-500 p-4 text-left text-white hover:bg-sea-600">
          <span className="flip-back relative h-16 w-12 shrink-0 -rotate-6 rounded-lg" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block font-display text-xl">
              {bg ? (fresh.length === 1 ? "Имаш нова карта" : `Имаш ${fresh.length} нови карти`) : fresh.length === 1 ? "You have a new card" : `You have ${fresh.length} new cards`}
            </span>
            <span className="block text-sm text-white/85">{bg ? (fresh.length === 1 ? "Докосни, за да я отвориш" : "Докосни, за да ги отвориш") : "Tap to open"}</span>
          </span>
        </button>
      )}
      {deck && (
        <Opening
          deck={deck}
          lang={lang}
          onFlip={(f) => addSeenCards(uid, [f])}
          onDone={(all) => {
            if (all) addSeenCards(uid, fresh.map((c) => c.fleet));
            setDeck(null);
          }}
        />
      )}
    </>
  );
}

function Opening({ deck, lang, onFlip, onDone }: { deck: CardItem[]; lang: string; onFlip: (fleet: string) => void; onDone: (all: boolean) => void }) {
  const bg = lang !== "en";
  const dlg = useRef<HTMLDialogElement>(null);
  const paper = useRef<HTMLCanvasElement>(null);
  const [i, setI] = useState(0);
  const [up, setUp] = useState(false);
  const c = deck[i];
  const T = TIER[c.tier];
  const last = i === deck.length - 1;

  useEffect(() => {
    dlg.current!.showModal();
    const root = document.documentElement;
    const was = root.style.overflow;
    root.style.overflow = "hidden";
    return () => void (root.style.overflow = was);
  }, []);

  const flip = () => {
    if (up) return;
    setUp(true);
    onFlip(c.fleet);
    if (c.tier !== "legendary" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    import("canvas-confetti").then(({ default: confetti }) => {
      if (!paper.current) return;
      const fire = confetti.create(paper.current, { resize: true });
      setTimeout(() => fire({ particleCount: 130, spread: 85, startVelocity: 38, origin: { y: 0.45 }, colors: ["#FBBF24", "#F59E0B", "#3B98D0", "#FFFFFF"] }), 380);
    });
  };

  return (
    <dialog ref={dlg} aria-label={bg ? "Нова карта" : "New card"} onCancel={() => onDone(false)} className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-[#0B121A]/95 p-0 text-white">
      <div className="grid size-full place-content-center justify-items-center gap-6 px-6">
        <p className="text-sm text-white/70">{deck.length > 1 ? (bg ? `Карта ${i + 1} от ${deck.length}` : `Card ${i + 1} of ${deck.length}`) : bg ? "Нова карта" : "New card"}</p>
        <button key={c.fleet} type="button" onClick={flip} aria-label={up ? `${c.fleet}, ${bg ? T.bg : T.en}` : bg ? "Обърни картата" : "Flip the card"} className="flip w-60 text-left text-ink" data-up={up || undefined} style={{ scale: "1" }}>
          <span className="flip-in block">
            <span className="flip-side flip-back absolute inset-0 rounded-2xl" />
            <span className={`flip-side block rounded-2xl bg-gradient-to-br p-[3px] ${T.frame} ${T.glow}`} style={{ transform: "rotateY(180deg)" }}>
              <CardFace c={c} lang={lang} />
            </span>
          </span>
        </button>
        <div className="grid h-28 content-start justify-items-center gap-3" aria-live="polite">
          {up ? (
            <>
              <p className="rise font-display text-2xl">{T.icon} {bg ? T.bg : T.en}</p>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  if (last) return onDone(true);
                  setUp(false);
                  setI(i + 1);
                }}
                className="min-h-11 rounded-xl bg-white px-6 py-2.5 font-semibold text-[#0F1B26]"
              >
                {last ? (bg ? "Готово" : "Done") : bg ? "Следваща карта" : "Next card"}
              </button>
            </>
          ) : (
            <p className="text-white/80">{bg ? "Докосни картата" : "Tap the card"}</p>
          )}
        </div>
      </div>
      <canvas ref={paper} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />
      <button type="button" onClick={() => onDone(false)} aria-label={bg ? "Затвори" : "Close"} className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-white/10 text-2xl leading-none hover:bg-white/20">×</button>
    </dialog>
  );
}
