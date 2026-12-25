"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { MAX_TILT, NO_EDIT, isEdited, renderEdit, straight, type Edit } from "@/lib/photo-edit";

const MIN = 0.15; // най-малката рамка – част от снимката
const MIN_EDGE = 800; // колкото и при качването
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
// кои страни мести всяка дръжка: -1 лява/горна, 1 дясна/долна
const HANDLES = [
  [-1, -1, "горе вляво", "top left"], [0, -1, "горе", "top"], [1, -1, "горе вдясно", "top right"], [1, 0, "вдясно", "right"],
  [1, 1, "долу вдясно", "bottom right"], [0, 1, "долу", "bottom"], [-1, 1, "долу вляво", "bottom left"], [-1, 0, "вляво", "left"],
] as const;

function drag(e: Edit, hx: number, hy: number, dx: number, dy: number): Edit {
  if (!hx && !hy) return { ...e, x: clamp(e.x + dx, 0, 1 - e.w), y: clamp(e.y + dy, 0, 1 - e.h) };
  let { x, y, w, h } = e;
  if (hx < 0) { const r = x + w; x = clamp(x + dx, 0, r - MIN); w = r - x; }
  if (hx > 0) w = clamp(w + dx, MIN, 1 - x);
  if (hy < 0) { const b = y + h; y = clamp(y + dy, 0, b - MIN); h = b - y; }
  if (hy > 0) h = clamp(h + dy, MIN, 1 - y);
  return { ...e, x, y, w, h };
}

/** ✂️ Изправи и изрежи: плъзгач за наклона, завъртане и рамка, която се дърпа с пръст. */
export function PhotoEdit({ source, initial, lang, onCancel, onDone }: { source: HTMLCanvasElement; initial: Edit; lang: string; onCancel: () => void; onDone: (e: Edit) => void }) {
  const bg = lang !== "en";
  const [e, setE] = useState(initial);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [grab, setGrab] = useState<{ hx: number; hy: number; px: number; py: number; from: Edit; r: DOMRect } | null>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const full = { ...NO_EDIT, q: e.q, a: e.a };
    renderEdit(source, full, Math.min(1, 1100 / Math.max(source.width, source.height)), canvas.current);
  }, [source, e.q, e.a]);

  const v = straight(source, e);
  const small = Math.max(e.w * v.width, e.h * v.height) < MIN_EDGE;

  const down = (hx: number, hy: number) => (ev: PointerEvent<HTMLElement>) => {
    const box = ev.currentTarget.closest("[data-photo]");
    if (!box) return;
    ev.stopPropagation();
    ev.currentTarget.setPointerCapture(ev.pointerId);
    setGrab({ hx, hy, px: ev.clientX, py: ev.clientY, from: e, r: box.getBoundingClientRect() });
  };
  const move = (ev: PointerEvent) => {
    const g = grab;
    if (g) setE(drag(g.from, g.hx, g.hy, (ev.clientX - g.px) / g.r.width, (ev.clientY - g.py) / g.r.height));
  };
  const up = () => setGrab(null);
  const key = (hx: number, hy: number) => (ev: KeyboardEvent) => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[ev.key];
    if (!d) return;
    ev.preventDefault();
    ev.stopPropagation();
    setE((x) => drag(x, hx, hy, d[0] * 0.01, d[1] * 0.01));
  };
  const events = (hx: number, hy: number) => ({ onPointerDown: down(hx, hy), onPointerMove: move, onPointerUp: up, onPointerCancel: up, onKeyDown: key(hx, hy) });
  const pct = (n: number) => `${n * 100}%`;
  const chip = "min-h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-canvas disabled:opacity-40";

  return (
    <div className="space-y-4">
      <div>
        <p className="font-semibold">✂️ {bg ? "Изправи и изрежи" : "Straighten and crop"}</p>
        <p className="text-sm text-muted">{bg ? "Дръпни ъглите, за да махнеш излишното. С плъзгача изправяш наклона." : "Drag the corners to cut the rest away. The slider fixes the tilt."}</p>
      </div>
      <div className="flex justify-center rounded-xl bg-night p-5">
        <div data-photo className="relative select-none">
          <canvas ref={canvas} className="block h-auto max-h-[58dvh] w-auto max-w-full" />
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute" style={{ left: pct(e.x), top: pct(e.y), width: pct(e.w), height: pct(e.h), boxShadow: "0 0 0 9999px rgba(10,16,24,.62)" }} />
          </div>
          <div
            tabIndex={0}
            role="group"
            aria-label={bg ? "Рамка – премести със стрелките" : "Frame – move with the arrow keys"}
            {...events(0, 0)}
            className="absolute touch-none cursor-move border-2 border-white outline-offset-4"
            style={{
              left: pct(e.x), top: pct(e.y), width: pct(e.w), height: pct(e.h),
              backgroundImage: "linear-gradient(90deg, transparent calc(33.3% - 1px), rgba(255,255,255,.5) 33.3%, transparent calc(33.3% + 1px), transparent calc(66.6% - 1px), rgba(255,255,255,.5) 66.6%, transparent calc(66.6% + 1px)), linear-gradient(transparent calc(33.3% - 1px), rgba(255,255,255,.5) 33.3%, transparent calc(33.3% + 1px), transparent calc(66.6% - 1px), rgba(255,255,255,.5) 66.6%, transparent calc(66.6% + 1px))",
            }}
          >
            {HANDLES.map(([hx, hy, l, en]) => (
              <button
                key={en}
                type="button"
                aria-label={bg ? `Дръжка ${l}` : `Handle ${en}`}
                {...events(hx, hy)}
                className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 touch-none place-items-center"
                style={{ left: pct((hx + 1) / 2), top: pct((hy + 1) / 2) }}
              >
                <span className={`rounded-full bg-white shadow ${hx && hy ? "size-5" : hx ? "h-6 w-2" : "h-2 w-6"}`} />
              </button>
            ))}
          </div>
        </div>
      </div>
      <label className="block">
        <span className="flex justify-between text-sm font-medium">
          {bg ? "Наклон" : "Tilt"} <span className="num text-muted">{e.a > 0 ? "+" : ""}{e.a.toFixed(1)}°</span>
        </span>
        <input type="range" min={-MAX_TILT} max={MAX_TILT} step={0.1} value={e.a} onChange={(x) => setE({ ...e, a: Number(x.target.value) })} className="h-11 w-full accent-sea-500" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setE({ ...NO_EDIT, q: (e.q + 1) % 4, a: e.a })} className={chip}>↻ {bg ? "Завърти" : "Rotate"}</button>
        <button type="button" disabled={!isEdited(e)} onClick={() => setE(NO_EDIT)} className={chip}>{bg ? "Върни както беше" : "Reset"}</button>
      </div>
      {small && <p role="alert" className="text-sm text-scrapped">{bg ? "Рамката е твърде малка. Остави повече от снимката." : "The frame is too small. Keep more of the photo."}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="rounded-xl border border-line px-5 py-3 font-semibold hover:bg-canvas">{bg ? "Отказ" : "Cancel"}</button>
        <button type="button" disabled={small} onClick={() => onDone(e)} className="flex-1 rounded-xl bg-sea-500 px-5 py-3 font-semibold text-white hover:bg-sea-600 disabled:opacity-50">{bg ? "Готово" : "Done"}</button>
      </div>
    </div>
  );
}
