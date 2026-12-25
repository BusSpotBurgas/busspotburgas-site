"use client";

import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { FLAT, folds, PAPER_MODELS, unrolled, type Pt } from "@/lib/paper-models";
import { boxColor, Defs, Front, Lid, Rear, Roof, Side, Tyre, type Look } from "./PaperParts";
import { BodyNet, PartsSheet, Sheet } from "./PaperSheets";

/** Плоскост в 3D: w × h метра, центърът ѝ е в (x, y, z). 1em = 1 метър */
function Face({ w, h, x, y, z, turn = "", view, children }: { w: number; h: number; x: number; y: number; z: number; turn?: string; view?: string; children: ReactNode }) {
  const style: CSSProperties = { position: "absolute", width: `${w}em`, height: `${h}em`, left: `${-w / 2}em`, top: `${-h / 2}em`, transform: `translate3d(${x}em,${y}em,${z}em) ${turn}`, backfaceVisibility: "hidden", willChange: "transform" }; // will-change: иначе обърнатите назад стени остават размазани
  return <svg viewBox={view ?? `0 0 ${w} ${h}`} style={style} aria-hidden="true">{children}</svg>;
}

/** Сглобеният модел: същите рисунки, сложени на местата си */
function Model({ look }: { look: Look }) {
  const { m } = look;
  const L = m.parts[m.parts.length - 1][1];
  const cx = (x: number) => L / 2 - x; // носът е надясно
  const cy = (z: number) => m.H / 2 - z;
  const hb = m.H - m.floor;
  return (
    <>
      {m.parts.map(([a, b], i) => {
        const first = i === 0;
        const last = i === m.parts.length - 1;
        const front: Pt[] = first ? m.front : FLAT(m.H, m.floor);
        const rear: Pt[] = last ? m.rear : FLAT(m.H, m.floor);
        const r0 = a + front[0][0];
        const r1 = b - rear[0][0];
        const mid = { x: cx((a + b) / 2), y: cy(m.floor + hb / 2) };
        return (
          <div key={i} style={{ transformStyle: "preserve-3d", position: "absolute" }}>
            <Face w={b - a} h={hb} {...mid} z={m.W / 2}><Side look={look} part={i} right /></Face>
            <Face w={b - a} h={hb} {...mid} z={-m.W / 2} turn="rotateY(180deg)"><Side look={look} part={i} right={false} /></Face>
            <Face w={r1 - r0} h={m.W} x={cx((r0 + r1) / 2)} y={cy(m.H)} z={0} turn="rotateX(90deg)"><Roof look={look} part={i} /></Face>
            {folds(front).map((f, k) => (
              <Face key={`f${k}`} w={m.W} h={f.len} x={cx(a + (f.a[0] + f.b[0]) / 2)} y={cy((f.a[1] + f.b[1]) / 2)} z={0} turn={`rotateY(90deg) rotateX(${Math.atan2(f.a[0] - f.b[0], f.a[1] - f.b[1])}rad)`} view={`0 ${f.v0} ${m.W} ${f.len}`}>
                {first ? <Front look={look} /> : <rect width={m.W} height={unrolled(front)} fill="#4a5258" />}
              </Face>
            ))}
            {folds(rear).map((f, k) => (
              <Face key={`r${k}`} w={m.W} h={f.len} x={cx(b - (f.a[0] + f.b[0]) / 2)} y={cy((f.a[1] + f.b[1]) / 2)} z={0} turn={`rotateY(-90deg) rotateX(${Math.atan2(f.a[0] - f.b[0], f.a[1] - f.b[1])}rad)`} view={`0 ${f.v0} ${m.W} ${f.len}`}>
                {last ? <Rear look={look} /> : <rect width={m.W} height={unrolled(rear)} fill="#4a5258" />}
              </Face>
            ))}
          </div>
        );
      })}
      {/* хармоника */}
      {m.parts.length > 1 && [1, -1].map((s) => (
        <Face key={s} w={m.parts[1][0] - m.parts[0][1]} h={hb - 0.15} x={cx((m.parts[1][0] + m.parts[0][1]) / 2)} y={cy(m.floor + hb / 2)} z={s * (m.W / 2 - 0.08)} turn={s < 0 ? "rotateY(180deg)" : ""}>
          {Array.from({ length: 9 }, (_, k) => <rect key={k} x={k * 0.11} width={0.11} height={hb} fill={k % 2 ? "#5d666d" : "#7b858c"} />)}
        </Face>
      ))}
      {m.parts.length > 1 && <Face w={m.parts[1][0] - m.parts[0][1]} h={m.W - 0.16} x={cx((m.parts[1][0] + m.parts[0][1]) / 2)} y={cy(m.H - 0.08)} z={0} turn="rotateX(90deg)"><rect width={2} height={3} fill="#6a737a" /></Face>}
      {/* колела */}
      {m.axles.flatMap((x, i) => [1, -1].map((s) => (
        <Face key={`${x}${s}`} w={m.wheel} h={m.wheel} x={cx(x)} y={cy(m.wheel / 2)} z={s * (m.W / 2 + 0.07)} turn={s < 0 ? "rotateY(180deg)" : ""} view={`${-m.wheel / 2} ${-m.wheel / 2} ${m.wheel} ${m.wheel}`}><Tyre r={m.wheel / 2} twin={i > 0} /></Face>
      )))}
      {/* кутии на покрива */}
      {m.boxes.map((b, i) => {
        const len = b.x1 - b.x0;
        const c = boxColor(look, b.fill);
        const at = { x: cx((b.x0 + b.x1) / 2), y: cy(m.H + b.h / 2) };
        const wall = <><rect width={len} height={b.h} fill={c} /><rect width={len} height={b.h} fill="#000" fillOpacity={0.14} /></>;
        return (
          <div key={i} style={{ transformStyle: "preserve-3d", position: "absolute" }}>
            <Face w={len} h={b.w} x={at.x} y={cy(m.H + b.h)} z={0} turn="rotateX(90deg)"><Lid look={look} i={i} /></Face>
            <Face w={len} h={b.h} {...at} z={b.w / 2}>{wall}</Face>
            <Face w={len} h={b.h} {...at} z={-b.w / 2} turn="rotateY(180deg)">{wall}</Face>
            <Face w={b.w} h={b.h} x={cx(b.x0)} y={at.y} z={0} turn="rotateY(90deg)">{wall}</Face>
            <Face w={b.w} h={b.h} x={cx(b.x1)} y={at.y} z={0} turn="rotateY(-90deg)">{wall}</Face>
          </div>
        );
      })}
      {/* огледала */}
      {[1, -1].flatMap((s) => [90, -90].map((t) => (
        <Face key={`${s}${t}`} w={0.34} h={0.8} x={cx(-0.05)} y={cy(m.H - 0.75)} z={s * (m.W / 2 + 0.06)} turn={`rotateY(${t}deg)`}><rect width={0.34} height={0.8} rx={0.14} fill={t < 0 ? "#7f95a3" : "#14181b"} stroke="#14181b" strokeWidth={0.08} /></Face>
      )))}
      {m.poles && [0.35, -0.35].map((z) => (
        <Face key={z} w={5.6} h={0.07} x={cx(9.2)} y={cy(m.H + 1.05)} z={z} turn="rotateZ(14deg)"><rect width={5.6} height={0.07} fill="#2a3035" /></Face>
      ))}
    </>
  );
}

/** Моделът на маса: върти се с пръст, със стрелки или с бутоните */
export function BusStage({ look, lang }: { look: Look; lang: string }) {
  const bg = lang === "bg";
  const m = look.m;
  const L = m.parts[m.parts.length - 1][1];
  const model = useRef<HTMLDivElement>(null);
  const spin = useRef({ x: -14, y: -44 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const turn = (dx: number, dy: number) => {
    const s = spin.current;
    s.y += dx;
    s.x = Math.max(-80, Math.min(20, s.x + dy));
    if (model.current) model.current.style.transform = `rotateX(${s.x}deg) rotateY(${s.y}deg)`;
  };
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    turn((e.clientX - drag.current.x) * 0.5, -(e.clientY - drag.current.y) * 0.35);
    drag.current = { x: e.clientX, y: e.clientY };
  };

  return (
    <div>
      <div
        role="group"
        aria-label={bg ? `Сглобен модел: ${look.m.name}. Върти със стрелките.` : `Finished model: ${look.m.name}. Turn it with the arrow keys.`}
        tabIndex={0}
        onKeyDown={(e) => {
          const k = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
          if (!k) return;
          e.preventDefault();
          turn(k[0], k[1]);
        }}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        className="relative aspect-[4/3] cursor-grab touch-pan-y select-none overflow-hidden rounded-card bg-[radial-gradient(ellipse_at_50%_35%,#f7f3ea,#d9cfbc)] [container-type:inline-size] active:cursor-grabbing sm:aspect-[2/1]"
      >
        <div className="absolute left-1/2 top-[52%]" style={{ fontSize: `calc(100cqw / ${L * 1.08 + 1})`, perspective: "34em" }}>
          <div ref={model} style={{ transformStyle: "preserve-3d", transform: "rotateX(-14deg) rotateY(-44deg)" }}>
            <div style={{ position: "absolute", width: `${L + 1}em`, height: `${m.W + 1.4}em`, left: `${-(L + 1) / 2}em`, top: `${-(m.W + 1.4) / 2}em`, transform: `translateY(${m.H / 2}em) rotateX(90deg)`, background: "radial-gradient(closest-side,rgb(60 45 25/.55),transparent)" }} />
            <Model look={look} />
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-sm text-muted">
        <button type="button" onClick={() => turn(-45, 0)} aria-label={bg ? "Завърти наляво" : "Turn left"} className="min-h-11 rounded-xl bg-canvas px-5 text-lg font-semibold hover:bg-line">↺</button>
        <span>{bg ? "Плъзни, за да го завъртиш" : "Drag to turn it"}</span>
        <button type="button" onClick={() => turn(45, 0)} aria-label={bg ? "Завърти надясно" : "Turn right"} className="min-h-11 rounded-xl bg-canvas px-5 text-lg font-semibold hover:bg-line">↻</button>
      </div>
    </div>
  );
}

const hex = /^#[0-9a-f]{6}$/i;

export function PaperBus({ lang, fleet, start }: { lang: string; fleet: Record<string, string>; start: string }) {
  const bg = lang === "bg";
  const known = start && fleet[start] && PAPER_MODELS.some((m) => m.id === fleet[start]);
  const [id, setId] = useState(known ? fleet[start] : "u12");
  const m = PAPER_MODELS.find((x) => x.id === id) ?? PAPER_MODELS[0];
  const [num, setNum] = useState(known ? start : m.num);
  const [line, setLine] = useState("15");
  const [dest, setDest] = useState("Летище");
  const [paint, setPaint] = useState(m.paint);

  const digits = num.replace(/\s/g, "");
  const plate = /^\d+$/.test(digits) ? m.plate(digits) : num.trim().toUpperCase();
  const look: Look = { m, paint, plate, line: line.trim().toUpperCase(), dest: dest.trim() };
  const L = m.parts[m.parts.length - 1][1];

  const pick = (next: string, keepNum = false) => {
    const n = PAPER_MODELS.find((x) => x.id === next)!;
    setId(next);
    setPaint(n.paint);
    if (!keepNum) setNum(n.num);
  };
  const typeNum = (v: string) => {
    setNum(v.slice(0, 10));
    const d = v.replace(/\D/g, "");
    if (fleet[d] && fleet[d] !== id && PAPER_MODELS.some((x) => x.id === fleet[d])) pick(fleet[d], true);
  };
  const input = "mt-1 min-h-11 w-full rounded-xl border border-line bg-canvas px-3 text-base";
  const pages = m.parts.length + 1;
  const title = `${m.name} · ${plate}`;
  const colors: [keyof typeof paint, string][] = [
    ["main", bg ? "Каросерия" : "Body"],
    ["low", bg ? "Долна част" : "Lower part"],
    ["roof", bg ? "Покрив" : "Roof"],
  ];

  return (
    <>
      <Defs />
      <div className="mt-5 grid grid-cols-1 gap-5 print:hidden lg:grid-cols-[1fr_20rem]">
        <div>
          <BusStage look={look} lang={lang} />
        </div>

        <div className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
          <label className="block text-sm font-semibold">
            {bg ? "Модел" : "Model"}
            <select value={id} onChange={(e) => pick(e.target.value)} className={input}>
              {PAPER_MODELS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            {bg ? "Номер на автобуса" : "Bus number"}
            <input value={num} onChange={(e) => typeNum(e.target.value)} maxLength={10} autoComplete="off" className={`${input} num`} />
            <span className="mt-1 block font-normal text-muted">{bg ? `На табелата: ${plate || "–"}. Може да напишеш и целия номер.` : `On the plate: ${plate || "–"}. You can type the full plate too.`}</span>
          </label>
          <div className="grid grid-cols-[5rem_1fr] gap-2">
            <label className="block text-sm font-semibold">
              {bg ? "Линия" : "Line"}
              <input value={line} onChange={(e) => setLine(e.target.value)} maxLength={4} autoComplete="off" className={`${input} num`} />
            </label>
            <label className="block text-sm font-semibold">
              {bg ? "Посока" : "Destination"}
              <input value={dest} onChange={(e) => setDest(e.target.value)} maxLength={24} autoComplete="off" className={input} />
            </label>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold">{bg ? "Цветове" : "Colours"}</legend>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {colors.map(([k, name]) => (
                <label key={k} className="text-center text-sm text-muted">
                  <input type="color" value={paint[k]} onChange={(e) => hex.test(e.target.value) && setPaint({ ...paint, [k]: e.target.value })} className="h-11 w-full cursor-pointer rounded-xl border border-line bg-canvas p-1" />
                  {name}
                </label>
              ))}
            </div>
            {JSON.stringify(paint) !== JSON.stringify(m.paint) && (
              <button type="button" onClick={() => setPaint(m.paint)} className="mt-2 min-h-11 text-sm font-semibold text-sea-600 hover:underline">{bg ? "Върни истинските цветове" : "Back to the real colours"}</button>
            )}
          </fieldset>
          <button type="button" onClick={() => window.print()} className="min-h-12 w-full rounded-xl bg-sea-500 px-4 font-semibold text-white hover:bg-sea-600">
            {bg ? `Печатай ${pages} листа A4` : `Print ${pages} A4 sheets`}
          </button>
          <p className="text-sm text-muted">{bg ? "Дебела хартия, легнал лист, мащаб 100 %." : "Thick paper, landscape, 100% scale."}</p>
        </div>
      </div>

      <h2 className="mt-8 font-display text-2xl print:hidden">{bg ? "Листовете" : "The sheets"}</h2>
      <p className="mt-1 text-muted print:hidden">
        {bg ? `Готовият модел е дълъг ${((L * 1000) / 720).toFixed(1).replace(".", ",")} см, в мащаб 1:72.` : `The finished model is ${((L * 1000) / 720).toFixed(1)} cm long, 1:72 scale.`}
      </p>
      <div className="mt-3 grid gap-4 print:mt-0 print:block">
        {m.parts.map((_, i) => (
          <div key={i} className="overflow-hidden rounded-xl border border-line bg-white p-2 print:rounded-none print:border-0 print:p-0">
            <Sheet title={title} n={i + 1} of={pages} bg={bg}><BodyNet look={look} part={i} bg={bg} /></Sheet>
          </div>
        ))}
        <div className="overflow-hidden rounded-xl border border-line bg-white p-2 print:rounded-none print:border-0 print:p-0">
          <Sheet title={title} n={pages} of={pages} bg={bg}><PartsSheet look={look} bg={bg} /></Sheet>
        </div>
      </div>
    </>
  );
}
