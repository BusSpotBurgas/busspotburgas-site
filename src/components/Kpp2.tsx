"use client";

import { useEffect, useMemo, useState } from "react";
import type { SignPattern } from "@/lib/led";
import type { Dest } from "./SignSimulator";

/**
 * Бордовият компютър KPP-2 от кабината (по видео от автобус на Бургасбус).
 * Шофьорът избира линия и посока – табелите отвън се сменят.
 * Служебната линия 999 има специалните надписи и тестовете на табелата.
 */

type Service = { name: string; text?: string; pattern?: SignPattern };
const SERVICE: Service[] = [
  { name: "АВАРИЯ", text: "Авария" },
  { name: "ТЕСТ ДРАЙВ", text: "Тест драйв" },
  { name: "УЧЕБЕН", text: "Учебен" },
  { name: "СЛУЖЕБЕН", text: "Служебен" },
  { name: "ЕКСКУРЗИЯ", text: "Екскурзия" },
  { name: "ТЕХНИЧЕСКИ КУРС", text: "Технически курс" },
  { name: "АВАРИЯ ЗА ДЕПО", text: "Авария за депо" },
  { name: "ЗА ДЕПО", text: "За депо" },
  { name: "РАБОТНИЧЕСКИ", text: "Работнически" },
  { name: "УЧИЛИЩЕН", text: "Училищен" },
  { name: "ВМЕСТО ТРАМВАЙ", text: "Вместо трамвай" },
  { name: "ВМЕСТО АВТОБУС", text: "Вместо автобус" },
  { name: "ПОЧИВКА ЗА ХРАНЕНЕ", text: "Почивка за хранене" },
  { name: "ЗА ДЕПО", text: "За депо" },
  { name: "ЛЯВА И ДЯСНА ЛИНИЯ", pattern: "edges" },
  { name: "ЧЕРНА ТАБЛИЦА", pattern: "black" },
  { name: "БЕЛИ ТАБЛИЦИ", pattern: "white" },
  { name: "РЕШЕТКА 1", pattern: "grid1" },
  { name: "РЕШЕТКА 2", pattern: "grid2" },
  { name: "ВЕРТИКАЛНИ ЛИНИИ 1", pattern: "vert1" },
  { name: "ВЕРТИКАЛНИ ЛИНИИ 2", pattern: "vert2" },
  { name: "ХОРИЗОНТАЛНИ ЛИНИИ 1", pattern: "horiz1" },
  { name: "ХОРИЗОНТАЛНИ ЛИНИИ 2", pattern: "horiz2" },
];

/** Избраното на табелата: Dest + по желание тестов шаблон. */
export type KppPick = Dest & { pattern?: SignPattern };

type Item = { label: string; pick: KppPick };
type Screen =
  | { k: "home" }
  | { k: "options"; i: number }
  | { k: "menu"; i: number }
  | { k: "line"; input: string; err?: boolean }
  | { k: "dir"; line: string; i: number }
  | { k: "user"; input: string }
  | { k: "info" }
  | { k: "settings" };

const OPTIONS = ["Напред", "Смяна на посоката", "Смяна на потребителя", "Прекъсни пътуването"];
const MENU = ["Линия", "Настройки", "Смяна на потребителя", "Информация"];

function serviceItems(): Item[] {
  return SERVICE.map((s, i) => ({
    label: s.name,
    pick: { code: 99900 + i, line: "", kind: "bus", front: s.text ?? s.name, side: s.text ?? s.name, pattern: s.pattern },
  }));
}

export function Kpp2({ dests, onSelect }: { dests: Dest[]; onSelect: (d: KppPick | null) => void }) {
  const [screen, setScreen] = useState<Screen>({ k: "home" });
  const [cur, setCur] = useState<{ line: string; idx: number; label: string; noStops: boolean } | null>({ line: "999", idx: 2, label: "УЧЕБЕН", noStops: true });
  const [driver, setDriver] = useState("1024");
  const [now, setNow] = useState<string>("");

  // При отваряне: 999/2 „Учебен“ (както на видеото)
  useEffect(() => {
    onSelect(serviceItems()[2].pick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Часовникът на дисплея (след зареждане, за да няма разлика сървър/браузър)
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString("bg-BG", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  // Линиите, които знае пултът (по номера, + 999)
  const lines = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const d of dests) {
      if (!d.line) continue;
      const arr = m.get(d.line) ?? [];
      arr.push({ label: (d.side || d.front).toUpperCase() + (d.holiday ? " ★ ПРАЗНИК" : ""), pick: d });
      m.set(d.line, arr);
    }
    m.set("999", serviceItems());
    return m;
  }, [dests]);

  const items = (line: string) => lines.get(line) ?? [];

  const choose = (line: string, i: number) => {
    const it = items(line)[i];
    if (!it) return;
    onSelect(it.pick);
    setCur({ line, idx: i, label: it.label, noStops: line === "999" });
    setScreen({ k: "home" });
  };

  // ── Бутоните ──
  // Трите под дисплея: ляв (C) = Откажи/Опция, среден = Избор/Потвърди, десен = надолу
  const left = () => {
    switch (screen.k) {
      case "home": return setScreen({ k: "options", i: 0 });
      case "options": case "info": case "settings": return setScreen({ k: "home" });
      case "menu": return cur ? setScreen({ k: "home" }) : undefined;
      case "line": return setScreen({ k: "menu", i: 0 });
      case "dir": return setScreen(cur ? { k: "home" } : { k: "menu", i: 0 });
      case "user": return setScreen({ k: "home" });
    }
  };
  const mid = () => {
    switch (screen.k) {
      case "options": {
        const o = screen.i;
        if (o === 0) return setScreen({ k: "home" }); // Напред – няма дефинирани спирки
        if (o === 1) return cur ? setScreen({ k: "dir", line: cur.line, i: cur.idx }) : undefined;
        if (o === 2) return setScreen({ k: "user", input: "" });
        // Прекъсни пътуването
        setCur(null);
        onSelect(null);
        return setScreen({ k: "menu", i: 0 });
      }
      case "menu": {
        const m = screen.i;
        if (m === 0) return setScreen({ k: "line", input: "" });
        if (m === 1) return setScreen({ k: "settings" });
        if (m === 2) return setScreen({ k: "user", input: "" });
        return setScreen({ k: "info" });
      }
      case "line": return ok();
      case "dir": return choose(screen.line, screen.i);
      case "user": return ok();
      case "home": return setScreen({ k: "menu", i: 0 });
      default: return setScreen({ k: "home" });
    }
  };
  const step = (d: number) => {
    if (screen.k === "options") setScreen({ ...screen, i: (screen.i + d + OPTIONS.length) % OPTIONS.length });
    else if (screen.k === "menu") setScreen({ ...screen, i: (screen.i + d + MENU.length) % MENU.length });
    else if (screen.k === "dir") {
      const n = items(screen.line).length;
      setScreen({ ...screen, i: (screen.i + d + n) % n });
    }
  };
  const digit = (n: string) => {
    if (screen.k === "home") return setScreen({ k: "line", input: n });
    if (screen.k === "line") return setScreen({ k: "line", input: (screen.input + n).slice(0, 3) });
    if (screen.k === "user") return setScreen({ k: "user", input: (screen.input + n).slice(0, 6) });
    if (screen.k === "dir") {
      // цифрите прескачат до реда с този номер
      const i = Number(n);
      if (i < items(screen.line).length) setScreen({ ...screen, i });
    }
  };
  const back = () => {
    if (screen.k === "line") setScreen({ k: "line", input: screen.input.slice(0, -1) });
    else if (screen.k === "user") setScreen({ k: "user", input: screen.input.slice(0, -1) });
    else left();
  };
  function ok() {
    if (screen.k === "line") {
      const l = String(Number(screen.input || "0"));
      if (!screen.input || !lines.has(l)) return setScreen({ ...screen, err: true });
      return setScreen({ k: "dir", line: l, i: 0 });
    }
    if (screen.k === "user") {
      if (screen.input) setDriver(screen.input);
      return setScreen({ k: "home" });
    }
    mid();
  }

  // Клавиатурата на компютъра
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (/^[0-9]$/.test(e.key)) digit(e.key);
      else if (e.key === "Enter") ok();
      else if (e.key === "Escape") left();
      else if (e.key === "Backspace") back();
      else if (e.key === "ArrowDown") step(1);
      else if (e.key === "ArrowUp") step(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  // ── Дисплеят ──
  const list = (title: string, rows: string[], i: number, numbered: boolean) => {
    const top = Math.max(0, Math.min(i - 3, rows.length - 4));
    return (
      <>
        <p className="border-b border-[#2b3a12]/60 font-bold">{title}</p>
        <ul className="mt-0.5 flex-1">
          {rows.slice(top, top + 4).map((r, k) => (
            <li key={top + k} className={`truncate px-0.5 ${top + k === i ? "bg-[#2b3a12] text-[#c9df7a]" : ""}`}>
              {numbered && <span className="mr-1.5 inline-block w-5 text-right">{top + k}</span>}
              {r}
            </li>
          ))}
        </ul>
      </>
    );
  };
  const soft = (a: string, b: string, c: string) => (
    <div className="mt-0.5 grid grid-cols-3 gap-1 text-[11px] font-bold">
      <span className={a ? "rounded-sm bg-[#2b3a12] px-1 text-center text-[#c9df7a]" : ""}>{a}</span>
      <span className={b ? "rounded-sm bg-[#2b3a12] px-1 text-center text-[#c9df7a]" : ""}>{b}</span>
      <span className={c ? "justify-self-end rounded-sm bg-[#2b3a12] px-1.5 text-center text-[#c9df7a]" : ""}>{c}</span>
    </div>
  );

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
            <p className="text-[15px] font-extrabold leading-tight">{cur ? cur.label : "Няма избрана линия"}</p>
            <p className="text-[11px]">{cur ? (cur.noStops ? "Няма дефинирани спирки" : `Шофьор ${driver}`) : "Избери линия от менюто"}</p>
          </div>
          {soft("Опция", "Меню", "")}
        </>
      );
      break;
    case "options":
      body = (<>{list("Опции", OPTIONS, screen.i, false)}{soft("Назад", "Избор", "⌄")}</>);
      break;
    case "menu":
      body = (<>{list("Главно меню", MENU, screen.i, false)}{soft(cur ? "Назад" : "", "Избор", "⌄")}</>);
      break;
    case "line":
      body = (
        <>
          <p className="border-b border-[#2b3a12]/60 font-bold">Линия</p>
          <div className="flex flex-1 flex-col items-center justify-center">
            <p className="text-[11px]">Въведи номер на линията</p>
            <p className={`num mt-1 min-w-16 border-b-2 border-[#2b3a12] text-center text-2xl font-extrabold ${screen.err ? "animate-pulse" : ""}`}>
              {screen.input || "_"}
            </p>
            {screen.err && <p className="mt-1 text-[11px] font-bold">Няма такава линия</p>}
          </div>
          {soft("Откажи", "Потвърди", "")}
        </>
      );
      break;
    case "dir":
      body = (<>{list(`Посока на линията: ${screen.line}`, items(screen.line).map((x) => x.label), screen.i, true)}{soft("Откажи", "Потвърди", "⌄⌃")}</>);
      break;
    case "user":
      body = (
        <>
          <p className="border-b border-[#2b3a12]/60 font-bold">Смяна на потребителя</p>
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
          <p className="border-b border-[#2b3a12]/60 font-bold">Информация</p>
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
          <p className="border-b border-[#2b3a12]/60 font-bold">Настройки</p>
          <div className="flex flex-1 items-center justify-center text-center text-[11px]">Нужна е парола на техник</div>
          {soft("Назад", "", "")}
        </>
      );
      break;
  }

  // ── Корпусът ──
  const fk = "grid size-9 place-items-center rounded-full border-2 border-[#3f7fb7] bg-[#e9eef2] text-xs font-bold text-[#24527d] shadow-[0_2px_0_rgba(0,0,0,.25)] active:translate-y-px";
  const key = "grid h-11 place-items-center rounded-lg bg-gradient-to-b from-[#f4f6f8] to-[#d5dbe1] text-[#2a5c8a] shadow-[0_2px_0_rgba(0,0,0,.3)] active:translate-y-px";
  const pad: [string, string][] = [["1", "?!$"], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"]];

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
          {/* ляво: F бутони + дисплей + трите бутона под него */}
          <div>
            <div className="flex items-stretch gap-2">
              <div className="flex flex-col justify-around gap-2">
                {["F1", "F2", "F3"].map((f) => (
                  <button key={f} type="button" className={fk} onClick={() => (f === "F1" ? setScreen({ k: "menu", i: 0 }) : undefined)}>{f}</button>
                ))}
              </div>
              <div
                className="flex h-[150px] min-w-0 flex-1 flex-col rounded-md border-[5px] border-[#2a2c2f] bg-gradient-to-b from-[#c9d98a] to-[#a9bf63] p-1.5 font-mono text-[12px] leading-tight text-[#1f2a0b] shadow-[inset_0_0_14px_rgba(0,0,0,.35)]"
                role="status"
                aria-live="polite"
              >
                {body}
              </div>
              <div className="flex flex-col justify-around gap-2">
                {["F4", "F5", "F6"].map((f) => (
                  <button key={f} type="button" className={fk} onClick={() => undefined}>{f}</button>
                ))}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-center gap-3">
              <button type="button" aria-label="C / Откажи" onClick={left} className="grid size-10 place-items-center rounded-full border-2 border-[#3f7fb7] bg-[#e9eef2] font-bold text-[#24527d] shadow-[0_2px_0_rgba(0,0,0,.25)] active:translate-y-px">C</button>
              <button type="button" aria-label="Избор / Потвърди" onClick={mid} className="grid h-11 w-28 place-items-center rounded-[50%] border-2 border-[#3f7fb7] bg-[#e9eef2] text-lg font-bold text-[#24527d] shadow-[0_2px_0_rgba(0,0,0,.25)] active:translate-y-px">⌣</button>
              <button type="button" aria-label="Надолу" onClick={() => step(1)} className="grid h-11 w-20 place-items-center rounded-[50%] border-2 border-[#3f7fb7] bg-[#e9eef2] text-lg font-bold text-[#24527d] shadow-[0_2px_0_rgba(0,0,0,.25)] active:translate-y-px">⌐</button>
            </div>
          </div>

          {/* дясно: клавиатурата */}
          <div className="mx-auto grid grid-cols-[repeat(4,3.2rem)] gap-1.5 rounded-xl border-2 border-[#3f7fb7] bg-[#cdd6de] p-2 sm:mx-0">
            {pad.slice(0, 3).map(([n, s]) => <button key={n} type="button" className={key} onClick={() => digit(n)}><span className="flex flex-col items-center leading-none"><span className="text-lg font-bold">{n}</span><span className="text-[8px] font-semibold">{s}</span></span></button>)}
            <button type="button" className={key} aria-label="Информация" onClick={() => setScreen({ k: "info" })}><span className="grid size-6 place-items-center rounded-full border-2 border-[#2a5c8a] text-sm font-black">i</span></button>
            {pad.slice(3, 6).map(([n, s]) => <button key={n} type="button" className={key} onClick={() => digit(n)}><span className="flex flex-col items-center leading-none"><span className="text-lg font-bold">{n}</span><span className="text-[8px] font-semibold">{s}</span></span></button>)}
            <button type="button" className={key} aria-label="Изтрий" onClick={back}><span className="text-lg font-black text-[#d6342c]">⌫</span></button>
            {pad.slice(6, 9).map(([n, s]) => <button key={n} type="button" className={key} onClick={() => digit(n)}><span className="flex flex-col items-center leading-none"><span className="text-lg font-bold">{n}</span><span className="text-[8px] font-semibold">{s}</span></span></button>)}
            <button type="button" className={`${key} row-span-2 h-auto`} aria-label="Потвърди" onClick={ok}><span className="flex flex-col items-center text-xl font-black"><span className="text-[#2fae4e]">✓</span><span className="text-base text-[#2a5c8a]">↵</span></span></button>
            <button type="button" className={`${key} col-span-2 text-xs font-bold`} onClick={() => step(-1)}>↓ SHIFT</button>
            <button type="button" className={key} onClick={() => digit("0")}><span className="flex flex-col items-center leading-none"><span className="text-lg font-bold">0</span><span className="text-[9px]">␣</span></span></button>
          </div>
        </div>
        <p className="mt-2 text-sm font-extrabold text-[#2a2c2f]">KPP-2</p>
      </div>
    </div>
  );
}
