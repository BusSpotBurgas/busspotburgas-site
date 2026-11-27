"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { composeSign, drawLed, type SignContent } from "@/lib/led";

export type Dest = { code: number; line: string; kind: "bus" | "express" | "trolley"; front: string; side: string };

type L = {
  front: string; side: string; rear: string; mobitec: string; custom: string; bus: string; color: string;
  number: string; frontText: string; sideText: string; hint: string; customHint: string; reset: string;
  colors: Record<"amber" | "white" | "yellow" | "green" | "red" | "blue" | "own", string>;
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
  solaris: { name: "Solaris Urbino", device: "Mobitec ICU 600", front: 144, side: 112, rear: 40 },
  irizar: { name: "Irizar ie bus", device: "Mobitec ICU 620", front: 160, side: 112, rear: 40 },
} as const;
const ROWS = 16;
const SPEED = 22; // точки в секунда при плъзгане

// ── Една табела ─────────────────────────────────────────────────────────
function Sign({ cols, content, color, label, small }: { cols: number; content: SignContent; color: string; label: string; small?: boolean }) {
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
    let last = performance.now();
    const frame = (now: number) => {
      off += ((now - last) / 1000) * SPEED;
      last = now;
      const { data, scrolling } = composeSign(cols, ROWS, content, off);
      drawLed(ctx, data, cols, ROWS, color, pitch);
      if (scrolling) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [cols, content, color]);
  return (
    <figure className={small ? "mx-auto w-full max-w-[220px]" : "w-full"}>
      <figcaption className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{label}</figcaption>
      <div className="rounded-xl bg-[#1b1c1f] p-2 shadow-card ring-1 ring-black/40">
        <canvas ref={ref} className="block h-auto w-full rounded-md" aria-label={`${label}: ${[content.num, content.text].filter(Boolean).join(" ")}`} role="img" />
      </div>
    </figure>
  );
}

// ── Пултът Mobitec ICU ──────────────────────────────────────────────────
function Key({ onClick, children, className = "", label }: { onClick: () => void; children: React.ReactNode; className?: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`grid select-none place-items-center rounded-[10px] bg-gradient-to-b from-[#2b2d33] to-[#16171a] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_2px_0_rgba(0,0,0,.6)] transition active:translate-y-px active:brightness-125 ${className}`}
    >
      {children}
    </button>
  );
}

function Controller({ dests, device, selected, onSelect, onClear }: { dests: Dest[]; device: string; selected: Dest | null; onSelect: (d: Dest) => void; onClear: () => void }) {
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
    setInput((v) => (v + d).slice(0, 3));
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
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const keys: [string, string][] = [
    ["1", ""], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"],
  ];

  return (
    <div className="mx-auto w-full max-w-[640px] rounded-[26px] bg-gradient-to-b from-[#26282e] to-[#101114] p-3 shadow-lift ring-1 ring-black/50 sm:p-4">
      <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">{device}</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        {/* Дисплей + F бутони */}
        <div className="min-w-0 flex-1">
          <div className="rounded-lg border-4 border-[#0c0d10] bg-gradient-to-b from-[#dceaf8] to-[#bcd5ee] p-2 font-mono text-[12px] leading-tight text-[#29307f] shadow-[inset_0_0_12px_rgba(0,0,0,.25)] sm:text-[13px]">
            <div className="flex h-[104px] flex-col">
              {screen === "home" ? (
                <div className="flex flex-1 gap-2">
                  <div className="flex min-w-0 flex-1 items-center">
                    {selected && (
                      <div className="w-full truncate rounded-sm border-2 border-[#29307f] px-1 py-0.5 text-[15px] font-bold">
                        <span className="mr-1 text-[18px]">{selected.line}</span>
                        {selected.side}
                      </div>
                    )}
                  </div>
                  <div className="w-[86px] shrink-0 self-center">
                    <p>Line : {selected?.line ?? ""}</p>
                    <p className={err ? "animate-pulse font-bold text-red-700" : ""}>
                      Dest : {input ? input + (err ? "?" : "_") : selected?.code ?? ""}
                    </p>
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
                  <ul className="mt-0.5 flex-1 border border-[#29307f]/60">
                    {list.slice(top, top + 3).map((d, i) => (
                      <li key={d.code}>
                        <button
                          type="button"
                          onClick={() => {
                            setIdx(top + i);
                            onSelect(d);
                            setScreen("home");
                          }}
                          className={`grid w-full grid-cols-[34px_44px_1fr] px-0.5 text-left ${top + i === idx ? "bg-[#29307f] text-[#dceaf8]" : ""}`}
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
                <span className="rounded-sm bg-[#3d5fae] px-3 font-bold text-white">{screen === "home" ? "Dest" : "Sort"}</span>
                {screen === "home" && selected && <span className="rounded-sm bg-[#7a4fb0] px-2 font-bold text-white">Clear all</span>}
              </div>
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-6 gap-1.5">
            <Key label="Начало" className="h-9" onClick={() => { setScreen("home"); setInput(""); setErr(false); }}>
              <span className="text-[#e9a51b]">⌂</span>
            </Key>
            <Key className="h-9 text-sm font-bold italic text-[#e9a51b]" onClick={() => (screen === "home" ? move(0) : setByLine((v) => !v))}>F1</Key>
            <Key className="h-9 text-sm font-bold italic text-[#e9a51b]" onClick={() => {}}>F2</Key>
            <Key className="h-9 text-sm font-bold italic text-[#e9a51b]" onClick={() => {}}>F3</Key>
            <Key className="h-9 text-sm font-bold italic text-[#e9a51b]" onClick={() => {}}>F4</Key>
            <Key className="h-9 text-sm font-bold italic text-[#e9a51b]" onClick={() => screen === "home" && onClear()}>F5</Key>
          </div>
        </div>

        {/* Цифри, стрелки, ✓ ✗ */}
        <div className="grid shrink-0 grid-cols-[auto_auto] items-end gap-3 self-center">
          <div className="grid grid-cols-3 gap-1.5">
            {keys.map(([n, s]) => (
              <Key key={n} label={n} className="h-10 w-14" onClick={() => digit(n)}>
                <span className="text-lg font-bold leading-none">
                  {n}
                  <span className="ml-0.5 align-top text-[8px] font-semibold text-[#e9a51b]">{s}</span>
                </span>
              </Key>
            ))}
            <span />
            <Key label="0" className="h-10 w-14" onClick={() => digit("0")}>
              <span className="text-lg font-bold">0</span>
            </Key>
          </div>
          <div className="grid gap-1.5">
            <Key label="Отказ" className="h-9 w-14" onClick={cancel}>
              <span className="text-xl font-black text-[#e23b3b]">✗</span>
            </Key>
            <Key label="Нагоре" className="h-9 w-14" onClick={() => move(-1)}>↑</Key>
            <Key label="Надолу" className="h-9 w-14" onClick={() => move(1)}>↓</Key>
            <Key label="Потвърди" className="h-9 w-14" onClick={ok}>
              <span className="text-xl font-black text-[#3ccf62]">✓</span>
            </Key>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Страницата ──────────────────────────────────────────────────────────
export function SignSimulator({ dests, l }: { dests: Dest[]; l: L }) {
  const [bus, setBus] = useState<keyof typeof BUSES>("irizar");
  const [mode, setMode] = useState<"mobitec" | "custom">("mobitec");
  const [color, setColor] = useState(COLORS[0].hex);
  const [sel, setSel] = useState<Dest | null>(dests.find((d) => d.line === "Б2") ?? dests[0] ?? null);
  const [custom, setCustom] = useState({ num: "Б2", front: "Меден Рудник - Терминал Юг - Славейков", side: "Славейков" });
  const b = BUSES[bus];

  const signs = useMemo(() => {
    if (mode === "custom") {
      return {
        front: { num: custom.num || undefined, text: custom.front || undefined },
        side: { num: custom.num || undefined, text: custom.side || undefined },
        rear: { num: custom.num || undefined },
      };
    }
    if (!sel) return { front: {}, side: {}, rear: {} };
    return { front: { num: sel.line, text: sel.front }, side: { num: sel.line, text: sel.side }, rear: { num: sel.line } };
  }, [mode, sel, custom]);

  const tab = (on: boolean) => `rounded-full px-4 py-2 text-sm font-semibold transition ${on ? "bg-sea-600 text-white" : "bg-surface text-ink ring-1 ring-line hover:ring-sea-300"}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={tab(mode === "mobitec")} onClick={() => setMode("mobitec")}>{l.mobitec}</button>
        <button type="button" className={tab(mode === "custom")} onClick={() => setMode("custom")}>{l.custom}</button>
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted">{l.bus}</span>
          <select value={bus} onChange={(e) => setBus(e.target.value as keyof typeof BUSES)} className="rounded-lg border border-line bg-surface px-2 py-1.5">
            {Object.entries(BUSES).map(([k, v]) => (
              <option key={k} value={k}>{v.name} · {v.device}</option>
            ))}
          </select>
        </label>
      </div>

      {/* Трите табели */}
      <section className="space-y-4 rounded-card border border-line bg-surface p-4 shadow-card">
        <Sign cols={b.front} content={signs.front} color={color} label={l.front} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[2fr_1fr]">
          <Sign cols={b.side} content={signs.side} color={color} label={l.side} />
          <Sign cols={b.rear} content={signs.rear} color={color} label={l.rear} small />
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
      </section>

      {mode === "mobitec" ? (
        <section className="space-y-3">
          <Controller dests={dests} device={b.device} selected={sel} onSelect={setSel} onClear={() => setSel(null)} />
          <p className="text-center text-sm text-muted">{l.hint}</p>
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
    </div>
  );
}
