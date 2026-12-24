"use client";

import { useEffect, useRef, useState, useTransition, type PointerEvent } from "react";
import type { Dictionary } from "@/lib/i18n";
import { REACTIONS, REACTION_KEYS, type Reaction, type ReactionCounts } from "@/lib/reactions";
import { setReactionAction } from "@/lib/social-actions";
import { LikeHeart } from "./LikeHeart";

const HOLD = 350; // мс задържане, за да се отвори изборът

/** Докосване = ❤️ (или маха реакцията); задържане или бутонът до него = избор от 5 реакции. */
export function LikeButton({ photoId, mine: initialMine, counts: initialCounts, t, canLike, lang }: { photoId: string; mine: Reaction | null; counts: ReactionCounts; t: Dictionary["social"]; canLike: boolean; lang: string }) {
  const bg = lang !== "en";
  const [mine, setMine] = useState(initialMine);
  const [counts, setCounts] = useState(initialCounts);
  const [burst, setBurst] = useState(0);
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState<Reaction | null>(null); // под пръста, докато се плъзга
  const [pending, start] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);

  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => !root.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", out);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const choose = (next: Reaction | null) => {
    setOpen(false);
    setOver(null);
    if (pending || next === mine) return;
    // Сменя се веднага (не чака сървъра); при грешка се връща обратно
    const was = mine;
    const before = counts;
    const now = { ...counts };
    if (was) now[was] = Math.max(0, (now[was] ?? 0) - 1);
    if (next) now[next] = (now[next] ?? 0) + 1;
    setMine(next);
    setCounts(now);
    if (next) setBurst((b) => b + 1);
    start(async () => {
      const r = await setReactionAction(photoId, next).catch(() => ({ ok: false }));
      if (!r.ok) {
        setMine(was);
        setCounts(before);
      }
    });
  };

  const under = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-reaction]")?.dataset.reaction ?? null) as Reaction | null;
  const total = REACTION_KEYS.reduce((n, k) => n + (counts[k] ?? 0), 0);
  const others = REACTION_KEYS.filter((k) => counts[k]);
  const pickLabel = bg ? "Избери реакция" : "Pick a reaction";

  return (
    <div ref={root} className="relative inline-flex flex-wrap items-center gap-2">
      {open && (
        <div role="group" aria-label={pickLabel} className="react-tray absolute bottom-full left-0 z-20 mb-2 flex rounded-full border border-line bg-surface p-1 shadow-lift">
          {REACTION_KEYS.map((k, i) => (
            <button
              key={k}
              type="button"
              data-reaction={k}
              aria-label={bg ? REACTIONS[k].bg : REACTIONS[k].en}
              title={bg ? REACTIONS[k].bg : REACTIONS[k].en}
              aria-pressed={mine === k}
              onClick={() => choose(mine === k ? null : k)}
              className={`react-item grid size-12 place-items-center rounded-full text-[26px] leading-none ${mine === k ? "bg-sea-100" : ""}`}
              data-over={over === k || undefined}
              style={{ animationDelay: `${i * 35}ms` }}
            >
              <span aria-hidden="true">{REACTIONS[k].icon}</span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        disabled={!canLike}
        title={canLike ? t.like : t.loginToComment}
        aria-pressed={mine !== null}
        onPointerDown={(e) => {
          held.current = false;
          if (!canLike || e.button !== 0) return;
          timer.current = setTimeout(() => {
            held.current = true;
            setOpen(true);
            navigator.vibrate?.(12);
          }, HOLD);
        }}
        onPointerMove={(e) => held.current && setOver(under(e))}
        onPointerUp={(e) => {
          clearTimeout(timer.current);
          if (!held.current) return;
          const k = under(e); // плъзнал е до реакция и е пуснал там
          if (k) choose(k);
          setOver(null);
        }}
        onPointerCancel={() => clearTimeout(timer.current)}
        onPointerLeave={() => !held.current && clearTimeout(timer.current)}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (held.current) return void (held.current = false); // беше задържане, не докосване
          choose(mine ? null : "heart");
        }}
        className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 font-semibold transition ${
          mine ? "border-scrapped/30 bg-scrapped/10 text-scrapped" : "border-line bg-surface hover:border-scrapped/40"
        }`}
        style={{ WebkitTouchCallout: "none", touchAction: "none" }}
      >
        {mine && mine !== "heart" ? (
          <span key={burst} className={`text-xl leading-none ${burst ? "heart-pop" : ""}`} aria-hidden="true">{REACTIONS[mine].icon}</span>
        ) : (
          <LikeHeart on={mine === "heart"} burst={mine === "heart" ? burst : 0} />
        )}
        <span className="tabular-nums">{total}</span> <span className="sr-only">{t.likes}</span>
      </button>
      {canLike && (
        <button type="button" aria-label={pickLabel} title={pickLabel} aria-expanded={open} onClick={() => setOpen(!open)} className="grid size-11 place-items-center rounded-full border border-line bg-surface text-lg hover:border-sea-300">
          <span aria-hidden="true">🙂</span>
        </button>
      )}
      {others.some((k) => k !== "heart") && (
        <span className="flex gap-2 text-sm text-muted">
          {others.map((k) => (
            <span key={k} className="tabular-nums">
              {REACTIONS[k].icon} {counts[k]}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
