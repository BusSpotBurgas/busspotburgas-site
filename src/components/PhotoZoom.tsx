"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

const MAX = 5;

/**
 * Снимката на цял екран: два пръста (или колелцето) приближават, двойно докосване – 2.5 пъти,
 * дърпане надолу, „назад“, Esc или ✕ затварят. Мести се направо с transform – без прерисуване на React.
 */
export function PhotoZoom({ src, alt, lang, children }: { src: string; alt: string; lang: string; children: ReactNode }) {
  const bg = lang !== "en";
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          history.pushState(null, ""); // „назад“ на телефона затваря снимката, а не страницата
          setOpen(true);
        }}
        aria-label={bg ? "Виж снимката на цял екран" : "View the photo full screen"}
        className="block w-full cursor-zoom-in"
        style={{ scale: "1" }}
      >
        {children}
        <span className="pointer-events-none absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-black/45 text-white" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </span>
      </button>
      {open && <Viewer src={src} alt={alt} bg={bg} onClosed={() => setOpen(false)} />}
    </>
  );
}

function Viewer({ src, alt, bg, onClosed }: { src: string; alt: string; bg: boolean; onClosed: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const v = useRef({ s: 1, x: 0, y: 0 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const tap = useRef({ at: 0, moved: 0 });

  const close = () => history.back(); // → popstate → onClosed

  const paint = (smooth: boolean) => {
    const el = img.current;
    if (!el) return;
    const { s, x, y } = v.current;
    el.style.transition = smooth ? "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    el.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    dlg.current!.style.backgroundColor = s === 1 ? `rgb(0 0 0 / ${Math.max(0.4, 1 - Math.abs(y) / 500)})` : "#000";
  };
  /** Снимката не излиза извън екрана */
  const clamp = () => {
    const el = img.current!;
    const c = v.current;
    const mx = Math.max(0, (el.offsetWidth * c.s - innerWidth) / 2);
    const my = Math.max(0, (el.offsetHeight * c.s - innerHeight) / 2);
    c.x = Math.min(mx, Math.max(-mx, c.x));
    c.y = Math.min(my, Math.max(-my, c.y));
  };
  /** Приближава така, че точката под пръстите остава на място */
  const zoomAt = (to: number, cx: number, cy: number) => {
    const c = v.current;
    const s = Math.min(MAX, Math.max(1, to));
    const px = cx - innerWidth / 2;
    const py = cy - innerHeight / 2;
    c.x = px - ((px - c.x) * s) / c.s;
    c.y = py - ((py - c.y) * s) / c.s;
    c.s = s;
    clamp();
  };

  useEffect(() => {
    const d = dlg.current!;
    d.showModal();
    const root = document.documentElement;
    const was = root.style.overflow;
    root.style.overflow = "hidden";
    window.addEventListener("popstate", onClosed);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(v.current.s * Math.exp(-e.deltaY / 400), e.clientX, e.clientY);
      paint(false);
    };
    d.addEventListener("wheel", wheel, { passive: false });
    return () => {
      root.style.overflow = was;
      window.removeEventListener("popstate", onClosed);
      d.removeEventListener("wheel", wheel);
    };
    // само при отваряне
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 1) tap.current.moved = 0;
    else tap.current.moved = 99; // щипване, не докосване
  };
  const move = (e: PointerEvent) => {
    const old = pts.current.get(e.pointerId);
    if (!old) return;
    const c = v.current;
    const dx = e.clientX - old.x;
    const dy = e.clientY - old.y;
    tap.current.moved += Math.abs(dx) + Math.abs(dy);
    const other = [...pts.current].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(old.x - other.x, old.y - other.y) || 1;
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      c.x += dx / 2;
      c.y += dy / 2;
      zoomAt((c.s * after) / before, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
    } else if (c.s > 1) {
      c.x += dx;
      c.y += dy;
      clamp();
    } else c.y += dy; // дърпане за затваряне
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    paint(false);
  };
  const up = (e: PointerEvent) => {
    if (!pts.current.delete(e.pointerId) || pts.current.size) return;
    const c = v.current;
    if (c.s === 1 && Math.abs(c.y) > 90 && e.type === "pointerup") return close();
    if (c.s < 1.05) v.current = { s: 1, x: 0, y: 0 };
    if (tap.current.moved < 10 && e.type === "pointerup") {
      if (e.timeStamp - tap.current.at < 300) {
        zoomAt(v.current.s > 1 ? 1 : 2.5, e.clientX, e.clientY);
        tap.current.at = 0;
      } else tap.current.at = e.timeStamp;
    }
    paint(true);
  };
  const step = (k: number) => {
    zoomAt(v.current.s * k, innerWidth / 2, innerHeight / 2);
    paint(true);
  };
  const btn = "grid size-11 place-items-center rounded-full bg-black/50 text-2xl leading-none text-white hover:bg-black/70";

  return (
    <dialog
      ref={dlg}
      aria-label={alt}
      className="zoom m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-black p-0"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      // плъзгането и стрелките тук не сменят снимката отдолу (SwipeNav)
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="grid size-full touch-none place-items-center" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={img} src={src} alt={alt} draggable={false} className="max-h-dvh max-w-full select-none" />
      </div>
      <div className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] flex gap-2">
        <button type="button" onClick={() => step(1 / 1.6)} aria-label={bg ? "Отдалечи" : "Zoom out"} className={btn}>−</button>
        <button type="button" onClick={() => step(1.6)} aria-label={bg ? "Приближи" : "Zoom in"} className={btn}>+</button>
        <button type="button" onClick={close} aria-label={bg ? "Затвори" : "Close"} className={btn}>×</button>
      </div>
    </dialog>
  );
}
