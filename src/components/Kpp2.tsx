"use client";

import { useEffect, useMemo, useState } from "react";
import type { SignPattern } from "@/lib/led";
import type { Dest } from "./SignSimulator";

/**
 * Бордовият компютър KPP-2 от кабината – точно както във видеото от автобус на Бургасбус:
 * Начало → „Опция“ → Опции → „Прекъсни пътуването“ → Главно меню → „Линия“ →
 * Избор на линия (3, Т1, Т2, 999) → Посока на линията → обратно на началния екран.
 * Служебната линия 999 има специалните надписи и тестовете на табелата.
 */

type Service = { name: string; text?: string; pattern?: SignPattern };
const SERVICE: Service[] = [
  { name: "АВАРИЯ", text: "АВАРИЯ" },
  { name: "ТЕСТ ДРАЙВ", text: "ТЕСТ ДРАЙВ" },
  { name: "УЧЕБЕН", text: "УЧЕБЕН" },
  { name: "СЛУЖЕБЕН", text: "СЛУЖЕБЕН" },
  { name: "ЕКСКУРЗИЯ", text: "ЕКСКУРЗИЯ" },
  { name: "ТЕХНИЧЕСКИ КУРС", text: "ТЕХНИЧЕСКИ КУРС" },
  { name: "АВАРИЯ ЗА ДЕПО", text: "АВАРИЯ ЗА ДЕПО" },
  { name: "ЗА ДЕПО", text: "ЗА ДЕПО" },
  { name: "РАБОТНИЧЕСКИ", text: "РАБОТНИЧЕСКИ" },
  { name: "УЧИЛИЩЕН", text: "УЧИЛИЩЕН" },
  { name: "ВМЕСТО ТРАМВАЙ", text: "ВМЕСТО ТРАМВАЙ" },
  { name: "ВМЕСТО АВТОБУС", text: "ВМЕСТО АВТОБУС" },
  { name: "ПОЧИВКА ЗА ХРАНЕНЕ", text: "ПОЧИВКА ЗА ХРАНЕНЕ" },
  { name: "ЗА ДЕПО", text: "ЗА ДЕПО" },
  { name: "ЛЯВА И ДЯСНА ЛИНИЯ", pattern: "edges" },
  { name: "ЧЕРНА ТАБЛИЦА", pattern: "black" },
  { name: "БЕЛИ ТАБЛИЦИ", pattern: "white" },
  { name: "РЕШЕТКА 1", pattern: "grid1" },
  { name: "РЕШЕТКА 2", pattern: "grid2" },
  { name: "ВЕРТИКАЛНИ ЛИНИИ 1", pattern: "vert1" },
  { name: "ВЕРТИКАЛНИ ЛИНИИ 2", pattern: "vert2" },
  { name: "ХОРИЗОНТАЛНИ ЛИНИИ", pattern: "horiz1" },
  { name: "ХОРИЗОНТАЛНИ ЛИНИИ", pattern: "horiz2" },
];

/** Линиите в „Избор на линия“ – както във видеото (код | име). */
const LINES: { code: string; name: string }[] = [
  { code: "3", name: "ТТ" },
  { code: "Т1", name: "Т1" },
  { code: "Т2", name: "Т2" },
  { code: "999", name: "999" },
];

/** Избраното на табелата: Dest + по желание тестов шаблон. */
export type KppPick = Dest & { pattern?: SignPattern };
type Item = { label: string; pick: KppPick };

type Screen =
  | { k: "home" }
  | { k: "options"; i: number }
  | { k: "menu"; i: number }
  | { k: "lines"; i: number }
  | { k: "dir"; line: string; i: number }
  | { k: "user"; input: string }
  | { k: "info" }
  | { k: "settings" };

const OPTIONS = ["Напред", "Смяна на посоката", "Смяна на потребителя", "Прекъсни пътуването"];
const MENU = ["Линия", "Настройки", "Смяна на потребителя", "Информации"];

const serviceItems = (): Item[] =>
  SERVICE.map((s, i) => ({
    label: s.name,
    pick: { code: 99900 + i, line: "", kind: "bus", front: s.text ?? s.name, side: s.text ?? s.name, pattern: s.pattern },
  }));

export function Kpp2({ dests, onSelect }: { dests: Dest[]; onSelect: (d: KppPick | null) => void }) {
  const [screen, setScreen] = useState<Screen>({ k: "home" });
  const [cur, setCur] = useState<{ line: string; idx: number; label: string } | null>({ line: "999", idx: 2, label: "УЧЕБЕН" });
  const [driver, setDriver] = useState("1024");
  const [now, setNow] = useState("");

  // При отваряне: 999/2 „Учебен“ (както във видеото)
  useEffect(() => {
    onSelect(serviceItems()[2].pick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Часовникът (след зареждане, за да няма разлика сървър/браузър)
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString("bg-BG", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  // Посоките на всяка линия: 999 – служебните; останалите – от кодовете на табелите
  const dirs = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const l of LINES) {
      if (l.code === "999") m.set("999", serviceItems());
      else
        m.set(
          l.code,
          dests
            .filter((d) => d.line === l.code)
            .map((d) => ({ label: (d.side || d.front).toUpperCase() + (d.holiday ? " ★" : ""), pick: d }))
        );
    }
    return m;
  }, [dests]);
  const items = (line: string) => dirs.get(line) ?? [];

  const choose = (line: string, i: number) => {
    const it = items(line)[i];
    if (!it) return;
    onSelect(it.pick);
    setCur({ line, idx: i, label: it.label });
    setScreen({ k: "home" });
  };

  // ── Бутоните ──
  // Под дисплея: C = Опция / Откажи / назад; средният = Избор / Потвърди; десният (люлка) = ⌐ надолу, ⌙ нагоре
  const c = () => {
    switch (screen.k) {
      case "home": return setScreen({ k: "options", i: 0 });
      case "options": case "info": case "settings": case "user": return setScreen({ k: "home" });
      case "menu": return cur ? setScreen({ k: "home" }) : undefined;
      case "lines": return setScreen({ k: "menu", i: 0 });
      case "dir": return setScreen(cur ? { k: "home" } : { k: "lines", i: Math.max(0, LINES.findIndex((l) => l.code === screen.line)) });
    }
  };
  const ok = () => {
    switch (screen.k) {
      case "options": {
        const o = screen.i;
        if (o === 0) return setScreen({ k: "home" }); // Напред – няма дефинирани спирки
        if (o === 1) return cur ? setScreen({ k: "dir", line: cur.line, i: cur.idx }) : undefined;
        if (o === 2) return setScreen({ k: "user", input: "" });
        // Прекъсни пътуването → Главно меню
        return setScreen({ k: "menu", i: 0 });
      }
      case "menu": {
        const m = screen.i;
        if (m === 0) return setScreen({ k: "lines", i: Math.max(0, LINES.findIndex((l) => l.code === (cur?.line ?? "Т1"))) });
        if (m === 1) return setScreen({ k: "settings" });
        if (m === 2) return setScreen({ k: "user", input: "" });
        return setScreen({ k: "info" });
      }
      case "lines": {
        const l = LINES[screen.i];
        return setScreen({ k: "dir", line: l.code, i: cur?.line === l.code ? cur.idx : 0 });
      }
      case "dir": return choose(screen.line, screen.i);
      case "user":
        if (screen.input) setDriver(screen.input);
        return setScreen({ k: "home" });
      default: return undefined;
    }
  };
  const len = () =>
    screen.k === "options" ? OPTIONS.length : screen.k === "menu" ? MENU.length : screen.k === "lines" ? LINES.length : screen.k === "dir" ? items(screen.line).length : 0;
  // Без превъртане в кръг – както на истинския (на последния ред остава само ⌃)
  const step = (d: number) => {
    if (!("i" in screen)) return;
    const n = len();
    setScreen({ ...screen, i: Math.min(n - 1, Math.max(0, screen.i + d)) } as Screen);
  };
  const digit = (n: string) => {
    if (screen.k === "user") return setScreen({ k: "user", input: (screen.input + n).slice(0, 6) });
    if (screen.k === "dir") {
      const i = Number(n);
      if (i < items(screen.line).length) setScreen({ ...screen, i });
    }
  };
  const del = () => (screen.k === "user" ? setScreen({ k: "user", input: screen.input.slice(0, -1) }) : c());

  // Клавиатурата на компютъра
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (/^[0-9]$/.test(e.key)) digit(e.key);
      else if (e.key === "Enter") ok();
      else if (e.key === "Escape") c();
      else if (e.key === "Backspace") del();
      else if (e.key === "ArrowDown") step(1);
      else if (e.key === "ArrowUp") step(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  // ── Дисплеят ──
  const arrows = (i: number, n: number) => (n <= 1 ? "" : i === 0 ? "⌄" : i === n - 1 ? "⌃" : "⌄⌃");
  const tag = "rounded-sm bg-[#2b3a12] px-1 text-center text-[#c9df7a]";
  const soft = (a: string, b: string, cc: string) => (
    <div className="mt-0.5 grid grid-cols-3 gap-1 text-[11px] font-bold">
      <span className={a ? tag : ""}>{a}</span>
      <span className={b ? tag : ""}>{b}</span>
      <span className={cc ? `${tag} justify-self-end px-2` : ""}>{cc}</span>
    </div>
  );
  const title = (t: string, right?: string) => (
    <p className="flex justify-between border-b border-[#2b3a12]/60 font-bold">
      <span className="truncate">{t}</span>
      {right && <span className="opacity-70">{right}</span>}
    </p>
  );
  /** Списък с 4 видими реда; в таблиците – колона вляво (номер/код) с черта. */
  const list = (rows: { a?: string; b: string }[], i: number, table: boolean) => {
    const top = Math.max(0, Math.min(i - 3, rows.length - 4));
    return (
      <ul className={`mt-0.5 flex-1 ${table ? "border border-[#2b3a12]/70" : ""}`}>
        {rows.slice(top, top + 4).map((r, k) => (
          <li key={top + k} className={`flex truncate ${top + k === i ? "bg-[#2b3a12] text-[#c9df7a]" : ""}`}>
            {table && <span className="w-8 shrink-0 border-r border-current pr-1 text-right">{r.a}</span>}
            <span className={`truncate ${table ? "pl-1" : "pl-4"}`}>{r.b}</span>
          </li>
        ))}
      </ul>
    );
  };

  let body: React.ReactNode;
  switch (screen.k) {
    case "home":
      body = (
        <>
          <div className="flex justify-between">
            <span className="font-bold">{now}</span>
            <span className="text-[10px] font-bold">🛰 GPS</span>
          </div>
          <p className="font-bold">{cur ? `${cur.line}/${cur.idx}` : "—"}</p>
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="text-[15px] font-extrabold leading-tight">{cur ? cur.label : "НЯМА ИЗБРАНА ЛИНИЯ"}</p>
            <p className="text-[11px]">Няма дефинирани спирки</p>
          </div>
          {soft("Опция", "", "")}
        </>
      );
      break;
    case "options":
      body = (<>{title("Опции", `1.${screen.i + 1}`)}{list(OPTIONS.map((b) => ({ b })), screen.i, false)}{soft("", "Избор", arrows(screen.i, OPTIONS.length))}</>);
      break;
    case "menu":
      body = (<>{title("Главно меню", String(screen.i + 1))}{list(MENU.map((b) => ({ b })), screen.i, false)}{soft("", "Избор", arrows(screen.i, MENU.length))}</>);
      break;
    case "lines":
      body = (<>{title("Избор на линия")}{list(LINES.map((l) => ({ a: l.code, b: l.name })), screen.i, true)}{soft("Откажи", "Потвърди", arrows(screen.i, LINES.length))}</>);
      break;
    case "dir": {
      const rows = items(screen.line).map((x, n) => ({ a: String(n), b: x.label }));
      body = (
        <>
          {title(`Посока на линията: ${screen.line}`)}
          {rows.length ? list(rows, screen.i, true) : <p className="flex-1 pt-3 text-center text-[11px]">Няма посоки за тази линия</p>}
          {soft("Откажи", "Потвърди", arrows(screen.i, rows.length))}
        </>
      );
      break;
    }
    case "user":
      body = (
        <>
          {title("Смяна на потребителя")}
          <div className="flex flex-1 flex-col items-center justify-center">
            <p className="text-[11px]">Служебен номер</p>
            <p className="num mt-1 min-w-20 border-b-2 border-[#2b3a12] text-center text-2xl font-extrabold">{screen.input || "_"}</p>
          </div>
          {soft("Откажи", "Потвърди", "")}
        </>
      );
      break;
    case "info":
      body = (
        <>
          {title("Информации")}
          <div className="flex-1 text-[11px] leading-snug">
            <p>KPP-2 · Бургасбус</p>
            <p>Шофьор: {driver}</p>
            <p>Линия: {cur ? `${cur.line}/${cur.idx}` : "—"}</p>
            <p>Симулатор · busspotburgas</p>
          </div>
          {soft("Назад", "", "")}
        </>
      );
      break;
    case "settings":
      body = (
        <>
          {title("Настройки")}
          <div className="flex flex-1 items-center justify-center text-center text-[11px]">Нужна е парола на техник</div>
          {soft("Назад", "", "")}
        </>
      );
      break;
  }

  // ── Корпусът ──
  const fk = "grid size-9 place-items-center rounded-full border-2 border-[#3f7fb7] bg-[#e9eef2] text-xs font-bold text-[#24527d] shadow-[0_2px_0_rgba(0,0,0,.25)] active:translate-y-px";
  const key = "grid h-11 place-items-center rounded-lg bg-gradient-to-b from-[#f4f6f8] to-[#d5dbe1] text-[#2a5c8a] shadow-[0_2px_0_rgba(0,0,0,.3)] active:translate-y-px";
  const oval = "border-2 border-[#3f7fb7] bg-[#e9eef2] font-bold text-[#24527d] shadow-[0_2px_0_rgba(0,0,0,.25)] active:translate-y-px";
  const pad: [string, string][] = [["1", "?!$"], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"]];
  const num = ([n, s]: [string, string]) => (
    <button key={n} type="button" className={key} onClick={() => digit(n)}>
      <span className="flex flex-col items-center leading-none"><span className="text-lg font-bold">{n}</span><span className="text-[8px] font-semibold">{s}</span></span>
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-[720px] rounded-[18px] bg-[#1d1f22] p-2 shadow-lift">
      <div className="rounded-[14px] bg-gradient-to-b from-[#d9dee3] to-[#bfc6cd] p-3 ring-1 ring-black/30 sm:p-4">
        {/* горе: захранване, надпис (без марката на производителя), слот за карта */}
        <div className="mb-2 flex items-center gap-3">
          <span className="grid size-8 place-items-center rounded-full border-2 border-[#3f7fb7] bg-[#e9eef2] text-[#d6342c]" aria-hidden="true">⏻</span>
          <span className="font-display text-lg font-extrabold uppercase tracking-wide text-[#2f6fa8]">Бордови компютър</span>
          <span className="ml-auto hidden items-center gap-1 rounded-md bg-[#2f6fa8] px-2 py-1 text-[10px] font-bold text-white sm:flex">
            CF <span className="inline-block h-2 w-20 rounded-sm bg-[#1a1b1d]" /> ▲
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <div className="flex items-stretch gap-2">
              <div className="flex flex-col justify-around gap-2">
                {["F1", "F2", "F3"].map((f) => <button key={f} type="button" className={fk}>{f}</button>)}
              </div>
              <div
                className="flex h-[150px] min-w-0 flex-1 flex-col rounded-md border-[5px] border-[#2a2c2f] bg-gradient-to-b from-[#c9d98a] to-[#a9bf63] p-1.5 font-mono text-[12px] leading-tight text-[#1f2a0b] shadow-[inset_0_0_14px_rgba(0,0,0,.35)]"
                role="status"
                aria-live="polite"
              >
                {body}
              </div>
              <div className="flex flex-col justify-around gap-2">
                {["F4", "F5", "F6"].map((f) => <button key={f} type="button" className={fk}>{f}</button>)}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-center gap-3">
              <button type="button" aria-label="C – Опция / Откажи" onClick={c} className={`grid size-10 place-items-center rounded-full ${oval}`}>C</button>
              <button type="button" aria-label="Избор / Потвърди" onClick={ok} className={`grid h-11 w-28 place-items-center rounded-[50%] text-lg ${oval}`}>⌣</button>
              {/* люлка: горе ⌐ = надолу, долу ⌙ = нагоре */}
              <div className={`relative h-12 w-20 -rotate-[25deg] overflow-hidden rounded-[50%] ${oval}`}>
                <button type="button" aria-label="Надолу" onClick={() => step(1)} className="absolute inset-x-0 top-0 h-1/2 pr-3 text-right text-base hover:bg-black/5">⌐</button>
                <button type="button" aria-label="Нагоре" onClick={() => step(-1)} className="absolute inset-x-0 bottom-0 h-1/2 pl-3 text-left text-base hover:bg-black/5">⌙</button>
              </div>
            </div>
          </div>

          {/* дясно: клавиатурата */}
          <div className="mx-auto grid grid-cols-[repeat(4,3.2rem)] gap-1.5 rounded-xl border-2 border-[#3f7fb7] bg-[#cdd6de] p-2 sm:mx-0">
            {pad.slice(0, 3).map(num)}
            <button type="button" className={key} aria-label="Информации" onClick={() => setScreen({ k: "info" })}><span className="grid size-6 place-items-center rounded-full border-2 border-[#2a5c8a] text-sm font-black">i</span></button>
            {pad.slice(3, 6).map(num)}
            <button type="button" className={key} aria-label="Изтрий" onClick={del}><span className="text-lg font-black text-[#d6342c]">⌫</span></button>
            {pad.slice(6, 9).map(num)}
            <button type="button" className={`${key} row-span-2 h-auto`} aria-label="Потвърди" onClick={ok}><span className="flex flex-col items-center text-xl font-black"><span className="text-[#2fae4e]">✓</span><span className="text-base text-[#2a5c8a]">↵</span></span></button>
            <button type="button" className={`${key} col-span-2 text-xs font-bold`}>↓ SHIFT</button>
            {num(["0", "␣"])}
          </div>
        </div>
        <p className="mt-2 text-sm font-extrabold text-[#2a2c2f]">KPP-2</p>
      </div>
    </div>
  );
}
