"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { composeSign, drawLed, type SignContent, type SignPattern } from "@/lib/led";
import { GuessLine } from "./GuessLine";
import { Kpp2 } from "./Kpp2";
import { SignShare } from "./SignShare";

export type Dest = { code: number; line: string; kind: "bus" | "express" | "trolley"; front: string; side: string; holiday?: boolean; pattern?: SignPattern };

type L = {
  front: string; side: string; rear: string; mobitec: string; custom: string; bus: string; color: string;
  number: string; frontText: string; sideText: string; hint: string; customHint: string; reset: string;
  colors: Record<"amber" | "white" | "yellow" | "green" | "red" | "blue" | "own", string>;
  game: string;
  panel: string; panelMobitec: string; panelKpp: string; kppHint: string;
  share: { image: string; video: string; making: string; failed: string; noVideo: string };
  guess: { title: string; hint: string; score: string; streak: string; best: string; right: string; wrong: string; next: string };
};

const COLORS: { id: keyof L["colors"]; hex: string }[] = [
  { id: "amber", hex: "#ff9a1f" },
  { id: "white", hex: "#f2efe6" },
  { id: "yellow", hex: "#ffd21f" },
  { id: "green", hex: "#38e27a" },
  { id: "red", hex: "#ff3b30" },
  { id: "blue", hex: "#3aa3ff" },
];

// Размери на табелите в точки (редове × колони), по снимките
const BUSES = {
  solaris: { name: "Solaris Urbino", front: 144, side: 112, rear: 40 },
  irizar: { name: "Irizar ie bus", front: 160, side: 112, rear: 40 },
  // тролейбусите (напр. 13528) – с бордовия компютър KPP-2
  skoda: { name: "Škoda 26Tr Solaris (тролейбус)", front: 144, side: 112, rear: 40 },
} as const;
const ROWS = 16;
const SPEED = 22; // точки в секунда при плъзгане

// ── Една табела ─────────────────────────────────────────────────────────
/** Табела. Ако има няколко „страници“, те се редуват: неподвижна стои 3,5 с, плъзгаща се – докато мине веднъж. */
function Sign({ cols, pages, color, label, small }: { cols: number; pages: SignContent[]; color: string; label: string; small?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const pitch = 8;
    cv.width = cols * pitch;
    cv.height = ROWS * pitch;
    const ctx = cv.getContext("2d")!;
    let raf = 0;
    let off = 0;
    let page = 0;
    let pageStart = performance.now();
    let last = pageStart;
    const frame = (now: number) => {
      off += ((now - last) / 1000) * SPEED;
      last = now;
      const { data, scrolling, period } = composeSign(cols, ROWS, pages[page] ?? {}, off);
      drawLed(ctx, data, cols, ROWS, color, pitch);
      if (pages.length > 1) {
        const dur = scrolling ? (period / SPEED) * 1000 : 3500;
        if (now - pageStart >= dur) {
          page = (page + 1) % pages.length;
          pageStart = now;
          off = 0;
        }
      }
      if (scrolling || pages.length > 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [cols, pages, color]);
  return (
    <figure className={small ? "mx-auto w-full max-w-[220px]" : "w-full"}>
      <figcaption className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{label}</figcaption>
      <div className="rounded-xl bg-[#1b1c1f] p-2 shadow-card ring-1 ring-black/40">
        <canvas ref={ref} className="block h-auto w-full rounded-md" aria-label={`${label}: ${pages.map((p) => [p.num, p.text].filter(Boolean).join(" ")).join(" / ")}`} role="img" />
      </div>
    </figure>
  );
}

// ── Пултът на шофьора (два вида: Irizar – тъмен, Solaris – сив с овални бутони) ──
type Variant = "irizar" | "solaris";

function Key({ onClick, children, className = "", label, v }: { onClick: () => void; children: React.ReactNode; className?: string; label?: string; v: Variant }) {
  const look =
    v === "solaris"
      ? "rounded-[50%] bg-gradient-to-b from-[#f1eee6] to-[#c8c2b4] text-[#3b3b3b] shadow-[inset_0_1px_0_rgba(255,255,255,.8),0_3px_0_rgba(0,0,0,.45)]"
      : "rounded-[10px] bg-gradient-to-b from-[#2b2d33] to-[#16171a] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_2px_0_rgba(0,0,0,.6)]";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`grid select-none place-items-center transition active:translate-y-px active:brightness-110 ${look} ${className}`}
    >
      {children}
    </button>
  );
}

function Controller({ dests, selected, onSelect, onClear, v }: { dests: Dest[]; selected: Dest | null; onSelect: (d: Dest) => void; onClear: () => void; v: Variant }) {
  const [screen, setScreen] = useState<"home" | "list">("home");
  const [input, setInput] = useState("");
  const [idx, setIdx] = useState(0);
  const [byLine, setByLine] = useState(false);
  const [err, setErr] = useState(false);
  const list = useMemo(() => (byLine ? [...dests].sort((a, b) => a.line.localeCompare(b.line, "bg", { numeric: true }) || a.code - b.code) : dests), [dests, byLine]);
  const top = Math.max(0, Math.min(idx - 1, list.length - 3));

  const digit = (d: string) => {
    setErr(false);
    if (screen === "list") {
      // В списъка цифрите прескачат до кода
      const code = Number((input + d).slice(-3));
      const i = list.findIndex((x) => x.code === code);
      setInput((input + d).slice(-3));
      if (i >= 0) setIdx(i);
      return;
    }
    setInput((x) => (x + d).slice(0, 3));
  };
  const ok = () => {
    if (screen === "list") {
      const d = list[idx];
      if (d) onSelect(d);
      setScreen("home");
      setInput("");
      return;
    }
    const d = dests.find((x) => x.code === Number(input));
    if (d) {
      onSelect(d);
      setInput("");
    } else if (input) setErr(true);
  };
  const cancel = () => {
    setErr(false);
    if (input) setInput("");
    else if (screen === "list") setScreen("home");
  };
  const move = (step: number) => {
    if (screen !== "list") {
      setScreen("list");
      setIdx(Math.max(0, list.findIndex((x) => x.code === selected?.code)));
      return;
    }
    setIdx((i) => Math.min(list.length - 1, Math.max(0, i + step)));
  };
  const home = () => {
    setScreen("home");
    setInput("");
    setErr(false);
  };
  const f1 = () => (screen === "home" ? move(0) : setByLine((x) => !x));
  const f5 = () => screen === "home" && onClear();
  // ← и →: в списъка прелистват по 3, на началния екран ← трие последната цифра
  const left = () => (screen === "list" ? move(-3) : setInput((x) => x.slice(0, -1)));
  const right = () => (screen === "list" ? move(3) : undefined);

  // Клавиатура на компютъра: цифри, Enter, Esc, стрелки
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (/^[0-9]$/.test(e.key)) digit(e.key);
      else if (e.key === "Enter") ok();
      else if (e.key === "Escape" || e.key === "Backspace") cancel();
      else if (e.key === "ArrowDown") move(1);
      else if (e.key === "ArrowUp") move(-1);
      else if (e.key === "ArrowLeft") left();
      else if (e.key === "ArrowRight") right();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const keys: [string, string][] = [
    ["1", ""], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"],
  ];
  const sol = v === "solaris";
  const ink = sol ? "#0d2450" : "#29307f";
  const hl = sol ? "bg-[#0d2450] text-[#8fdcff]" : "bg-[#29307f] text-[#dceaf8]";

  // ── Дисплеят (общ за двата пулта, само цветовете се различават) ──
  const lcd = (
    <div
      className={`relative rounded-lg border-4 p-2 font-mono text-[12px] leading-tight shadow-[inset_0_0_12px_rgba(0,0,0,.25)] sm:text-[13px] ${
        sol ? "border-[#2c2e31] bg-gradient-to-b from-[#7fd6ff] to-[#3fb0f2]" : "border-[#0c0d10] bg-gradient-to-b from-[#dceaf8] to-[#bcd5ee]"
      }`}
      style={{ color: ink }}
    >
      {sol && <span className="absolute right-1.5 top-0.5 text-[9px] font-bold opacity-70">GPS</span>}
      <div className="flex h-[104px] flex-col">
        {screen === "home" ? (
          <div className="flex flex-1 gap-2">
            <div className="flex min-w-0 flex-1 items-center">
              {selected && (
                <div className="w-full truncate rounded-sm border-2 px-1 py-0.5 text-[15px] font-bold" style={{ borderColor: ink }}>
                  {selected.line && <span className="mr-1 text-[18px]">{selected.line}</span>}
                  {selected.front}
                </div>
              )}
            </div>
            <div className="w-[86px] shrink-0 self-center">
              <p>Line : {selected?.line ?? ""}</p>
              <p className={err ? "animate-pulse font-bold text-red-700" : ""}>Dest : {input ? input + (err ? "?" : "_") : selected?.code ?? ""}</p>
              <p>Extr :</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col">
            <div className="grid grid-cols-[34px_44px_1fr] opacity-80">
              <span>Dest</span>
              <span>Line</span>
              <span>Destination</span>
            </div>
            <ul className="mt-0.5 flex-1 border" style={{ borderColor: `${ink}99` }}>
              {list.slice(top, top + 3).map((d, i) => (
                <li key={d.code}>
                  <button
                    type="button"
                    onClick={() => {
                      setIdx(top + i);
                      onSelect(d);
                      setScreen("home");
                    }}
                    className={`grid w-full grid-cols-[34px_44px_1fr] px-0.5 text-left ${top + i === idx ? hl : ""}`}
                  >
                    <span>{d.code}</span>
                    <span>{d.line}</span>
                    <span className="truncate">{d.front}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-1 flex justify-between">
          <span className={`rounded-sm px-3 font-bold ${sol ? "bg-[#1c4f9c] text-[#bfe9ff]" : "bg-[#3d5fae] text-white"}`}>{screen === "home" ? "Dest" : "Sort"}</span>
          {screen === "home" && selected && (
            <span className={`rounded-sm px-2 font-bold ${sol ? "bg-[#1c4f9c] text-[#bfe9ff]" : "bg-[#7a4fb0] text-white"}`}>Clear all</span>
          )}
        </div>
      </div>
    </div>
  );

  const fLabel = sol ? "text-base font-bold" : "text-sm font-bold italic text-[#e9a51b]";
  const digitKeys = keys.map(([n, s]) => (
    <Key key={n} v={v} label={n} className={sol ? "h-10 w-full" : "h-10 w-14"} onClick={() => digit(n)}>
      {sol ? (
        <span className="flex flex-col items-center leading-none">
          <span className="text-lg font-semibold">{n}</span>
          <span className="text-[8px] font-semibold">{s}</span>
        </span>
      ) : (
        <span className="text-lg font-bold leading-none">
          {n}
          <span className="ml-0.5 align-top text-[8px] font-semibold text-[#e9a51b]">{s}</span>
        </span>
      )}
    </Key>
  ));
  const zero = (
    <Key v={v} label="0" className={sol ? "h-10 w-full" : "h-10 w-14"} onClick={() => digit("0")}>
      <span className={sol ? "flex flex-col items-center leading-none" : ""}>
        <span className="text-lg font-bold">0</span>
        {sol && <span className="text-[9px]">␣</span>}
      </span>
    </Key>
  );
  const no = (
    <Key v={v} label="Отказ" className={sol ? "h-10 w-full" : "h-9 w-14"} onClick={cancel}>
      <span className="text-xl font-black text-[#e23b3b]">✗</span>
    </Key>
  );
  const yes = (
    <Key v={v} label="Потвърди" className={sol ? "h-10 w-full" : "h-9 w-14"} onClick={ok}>
      <span className="text-xl font-black text-[#2fae4e]">✓</span>
    </Key>
  );

  if (sol) {
    // Solaris (като истинския): вляво дисплей и под него ⌂ F1–F5;
    // вдясно цифри 1–9, ред ↑ 0 ✗ и най-долу ← ↓ → ✓ – на един ред с F бутоните
    const k = "h-10 w-full";
    return (
      <div className="mx-auto w-full max-w-[780px] rounded-[22px] bg-[#111214] p-2.5 shadow-lift">
        <div className="relative rounded-[18px] bg-gradient-to-b from-[#64686d] to-[#474a4f] p-3 ring-1 ring-black/40 sm:p-4 sm:pl-8">
          {/* Лампичката горе вляво и USB капачето отстрани */}
          <span aria-hidden="true" className="absolute left-3 top-3 size-2.5 rounded-full bg-[#3b2a25] shadow-[inset_0_1px_2px_rgba(0,0,0,.7)]" />
          <span aria-hidden="true" className="absolute -left-1.5 top-[42%] hidden h-16 w-4 rounded-md bg-[#1b1c1e] shadow-md sm:block" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-1 flex-col justify-center">{lcd}</div>
              <div className="grid grid-cols-6 gap-1.5">
                <Key v={v} label="Начало" className={k} onClick={home}>
                  <span className="text-lg">⌂</span>
                </Key>
                <Key v={v} className={`${k} ${fLabel}`} onClick={f1}>F1</Key>
                <Key v={v} className={`${k} ${fLabel}`} onClick={() => {}}>F2</Key>
                <Key v={v} className={`${k} ${fLabel}`} onClick={() => {}}>F3</Key>
                <Key v={v} className={`${k} ${fLabel}`} onClick={() => {}}>F4</Key>
                <Key v={v} className={`${k} ${fLabel}`} onClick={f5}>F5</Key>
              </div>
            </div>
            <div className="mx-auto grid grid-cols-[repeat(4,3.4rem)] grid-rows-[repeat(5,2.5rem)] gap-1.5 sm:mx-0">
              <span />
              {digitKeys.slice(0, 3)}
              <span />
              {digitKeys.slice(3, 6)}
              <span />
              {digitKeys.slice(6, 9)}
              <span />
              <Key v={v} label="Нагоре" className={k} onClick={() => move(-1)}>
                <span className="text-lg font-black">↑</span>
              </Key>
              {zero}
              {no}
              <Key v={v} label="Наляво" className={k} onClick={left}>
                <span className="text-lg font-black">←</span>
              </Key>
              <Key v={v} label="Надолу" className={k} onClick={() => move(1)}>
                <span className="text-lg font-black">↓</span>
              </Key>
              <Key v={v} label="Надясно" className={k} onClick={right}>
                <span className="text-lg font-black">→</span>
              </Key>
              {yes}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Irizar: тъмен пулт
  return (
    <div className="mx-auto w-full max-w-[640px] rounded-[26px] bg-gradient-to-b from-[#26282e] to-[#101114] p-3 shadow-lift ring-1 ring-black/50 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          {lcd}
          <div className="mt-2.5 grid grid-cols-6 gap-1.5">
            <Key v={v} label="Начало" className="h-9" onClick={home}>
              <span className="text-[#e9a51b]">⌂</span>
            </Key>
            <Key v={v} className={`h-9 ${fLabel}`} onClick={f1}>F1</Key>
            <Key v={v} className={`h-9 ${fLabel}`} onClick={() => {}}>F2</Key>
            <Key v={v} className={`h-9 ${fLabel}`} onClick={() => {}}>F3</Key>
            <Key v={v} className={`h-9 ${fLabel}`} onClick={() => {}}>F4</Key>
            <Key v={v} className={`h-9 ${fLabel}`} onClick={f5}>F5</Key>
          </div>
        </div>
        <div className="grid shrink-0 grid-cols-[auto_auto] items-end gap-3 self-center">
          <div className="grid grid-cols-3 gap-1.5">
            {digitKeys}
            <span />
            {zero}
          </div>
          <div className="grid gap-1.5">
            {no}
            <Key v={v} label="Нагоре" className="h-9 w-14" onClick={() => move(-1)}>↑</Key>
            <Key v={v} label="Надолу" className="h-9 w-14" onClick={() => move(1)}>↓</Key>
            {yes}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Страницата ──────────────────────────────────────────────────────────
export function SignSimulator({ dests, l }: { dests: Dest[]; l: L }) {
  const [bus, setBus] = useState<keyof typeof BUSES>("irizar");
  const [panel, setPanel] = useState<"mobitec" | "kpp">("mobitec");
  const [mode, setMode] = useState<"mobitec" | "custom" | "game">("mobitec");
  const [color, setColor] = useState(COLORS[0].hex);
  const [sel, setSel] = useState<Dest | null>(dests.find((d) => d.code === 6) ?? dests[0] ?? null);
  const [custom, setCustom] = useState({ num: "Б2", front: "Меден Рудник - Терминал Юг - Славейков", side: "Славейков" });
  const b = BUSES[bus];

  const signs = useMemo(() => {
    if (mode === "custom") {
      return {
        front: [{ num: custom.num || undefined, text: custom.front || undefined }],
        side: [{ num: custom.num || undefined, text: custom.side || undefined }],
        rear: [{ num: custom.num || undefined }],
      };
    }
    if (!sel) return { front: [{}], side: [{}], rear: [{}] };
    // Тест на табелата (служебна линия 999 на KPP-2) – светят всички табели
    if (sel.pattern) {
      const p = [{ pattern: sel.pattern }];
      return { front: p, side: p, rear: p };
    }
    // Специални надписи (напр. „ЗА ГАРАЖ“) нямат номер – само текст отпред и отстрани
    const num = sel.line || undefined;
    // Отстрани е същото като отпред (главната табела)
    // „С Честит празник“: поздравът е в началото и се плъзга заедно с маршрута
    const main: SignContent = { num, text: sel.holiday ? `Честит празник!   ${sel.front}` : sel.front };
    const front = [main];
    return { front, side: front, rear: [num ? { num } : {}] };
  }, [mode, sel, custom]);

  // Опциите на пулта (автобус и вид пулт) – показват се под табелите, над самия пулт
  const busSelect = (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">{l.bus}</span>
      <select value={bus} onChange={(e) => { const v = e.target.value as keyof typeof BUSES; setBus(v); setPanel(v === "skoda" ? "kpp" : "mobitec"); }} className="rounded-lg border border-line bg-surface px-2 py-1.5">
        {Object.entries(BUSES).map(([k, v]) => (
          <option key={k} value={k}>{v.name}</option>
        ))}
      </select>
    </label>
  );
  const panelSelect = (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">{l.panel}</span>
      <select value={panel} onChange={(e) => { const p = e.target.value as "mobitec" | "kpp"; setPanel(p); setBus(p === "kpp" ? "skoda" : bus === "skoda" ? "solaris" : bus); }} className="rounded-lg border border-line bg-surface px-2 py-1.5">
        <option value="mobitec">{l.panelMobitec}</option>
        <option value="kpp">{l.panelKpp}</option>
      </select>
    </label>
  );

  const tab = (on: boolean) => `rounded-full px-4 py-2 text-sm font-semibold transition ${on ? "bg-sea-600 text-white" : "bg-surface text-ink ring-1 ring-line hover:ring-sea-300"}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={tab(mode === "mobitec")} onClick={() => setMode("mobitec")}>{l.mobitec}</button>
        <button type="button" className={tab(mode === "custom")} onClick={() => setMode("custom")}>{l.custom}</button>
        <button type="button" className={tab(mode === "game")} onClick={() => setMode("game")}>🎲 {l.game}</button>
        {mode === "custom" && (
          <>
            <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
            {busSelect}
          </>
        )}
      </div>

      {mode === "game" ? (
        <GuessLine dests={dests} color={color} t={l.guess} />
      ) : (
      <>
      {/* Трите табели */}
      <section className="space-y-4 rounded-card border border-line bg-surface p-4 shadow-card">
        <Sign cols={b.front} pages={signs.front} color={color} label={l.front} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[2fr_1fr]">
          <Sign cols={b.side} pages={signs.side} color={color} label={l.side} />
          <Sign cols={b.rear} pages={signs.rear} color={color} label={l.rear} small />
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-sm text-muted">{l.color}</span>
          {COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              title={l.colors[c.id]}
              aria-label={l.colors[c.id]}
              aria-pressed={color === c.hex}
              onClick={() => setColor(c.hex)}
              className={`size-8 rounded-full ring-2 ring-offset-2 ring-offset-surface transition ${color === c.hex ? "ring-ink" : "ring-transparent hover:ring-line"}`}
              style={{ background: c.hex, boxShadow: `0 0 10px ${c.hex}` }}
            />
          ))}
          <label className="flex items-center gap-1.5 text-sm" title={l.colors.own}>
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="size-8 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label={l.colors.own} />
            <span className="text-muted">{l.colors.own}</span>
          </label>
        </div>
        <SignShare cols={b.front} content={signs.front[0] ?? {}} color={color} t={l.share} name={(mode === "custom" ? custom.num : sel?.line) || "busspot"} />
      </section>

      {mode === "mobitec" ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {busSelect}
            {panelSelect}
          </div>
          {panel === "kpp" ? (
            <>
              <Kpp2 dests={dests} onSelect={setSel} />
              <p className="text-center text-sm text-muted">{l.kppHint}</p>
            </>
          ) : (
            <>
              <Controller v={bus === "skoda" ? "solaris" : bus} dests={dests} selected={sel} onSelect={setSel} onClear={() => setSel(null)} />
              <p className="text-center text-sm text-muted">{l.hint}</p>
            </>
          )}
        </section>
      ) : (
        <section className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
          <p className="text-sm text-muted">{l.customHint}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr]">
            <label className="text-sm">
              <span className="mb-1 block font-semibold">{l.number}</span>
              <input value={custom.num} maxLength={4} onChange={(e) => setCustom({ ...custom, num: e.target.value })} className="w-full rounded-lg border border-line bg-canvas px-3 py-2" />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold">{l.frontText}</span>
              <input value={custom.front} maxLength={80} onChange={(e) => setCustom({ ...custom, front: e.target.value })} className="w-full rounded-lg border border-line bg-canvas px-3 py-2" />
            </label>
            <span className="hidden sm:block" />
            <label className="text-sm">
              <span className="mb-1 block font-semibold">{l.sideText}</span>
              <input value={custom.side} maxLength={40} onChange={(e) => setCustom({ ...custom, side: e.target.value })} className="w-full rounded-lg border border-line bg-canvas px-3 py-2" />
            </label>
          </div>
          <button type="button" onClick={() => setCustom({ num: "", front: "", side: "" })} className="text-sm font-semibold text-sea-600 hover:underline">
            {l.reset}
          </button>
        </section>
      )}
      </>
      )}
    </div>
  );
}
