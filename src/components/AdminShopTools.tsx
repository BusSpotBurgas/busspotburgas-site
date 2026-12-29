"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { adminAllAction, adminCodeAddAction, adminCodeStopAction, adminSaleAddAction, adminSaleStopAction } from "@/lib/shop-actions";
import type { GiftItem } from "./AdminCoins";

export type Code = { code: string; amount: number; max: number | null; used: number; until: string; on: boolean };
export type Sale = { id: number; percent: number; what: string; when: string; state: "now" | "soon"; told: string | null };

const ERR: Record<string, string> = {
  not_admin: "Само админ, влязъл с код, може да прави това.",
  nobody: "Всички вече го имат. Избери друг предмет.",
  twice: "Този подарък вече е раздаден.",
  bad_amount: "Напиши число от 1 до 10 000.",
  bad_code: "Кодът трябва да е от 4 до 24 букви и цифри.",
  bad_max: "За колко души: число от 1 до 100 000 или празно.",
  bad_date: "Провери датите. Краят не може да е минал.",
  bad_percent: "Процентът е от 5 до 90.",
  code_exists: "Вече има такъв код. Измисли друг.",
  unavailable: "Избери поне един предмет.",
};
const field = "mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-base font-normal outline-none focus:border-sea-400";
const main = "w-full rounded-xl bg-sea-500 py-2.5 font-bold text-white disabled:opacity-40";
const num = (s: string) => (/^\d{1,6}$/.test(s.trim()) ? Number(s) : 0);
type Res = { ok: true; text: string } | { error: string };

/** Общото за трите панела: въпрос преди действието, съобщение след него, презареждане */
function useAct() {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [pending, run] = useTransition();
  const act = (question: string, what: () => Promise<Res>, done?: () => void) => {
    if (!confirm(question)) return;
    run(async () => {
      const r = await what().catch((): Res => ({ error: "generic" }));
      if ("error" in r) return setMsg({ ok: false, text: ERR[r.error] ?? "Нещо се обърка. Презареди страницата и виж дали е станало." });
      setMsg({ ok: true, text: r.text });
      done?.();
      router.refresh();
    });
  };
  const box = <p aria-live="polite" className={msg ? `rounded-xl border p-3 text-sm font-semibold ${msg.ok ? "border-run/40 bg-run/5 text-run" : "border-scrapped/30 bg-scrapped/5 text-scrapped"}` : "sr-only"}>{msg?.text}</p>;
  return { act, pending, box };
}

function Panel({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <details className="group rounded-card border border-line bg-surface shadow-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-display text-lg font-bold">{title}</span>
          <span className="block text-sm text-muted">{lead}</span>
        </span>
        <span className="shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true">▾</span>
      </summary>
      <div className="space-y-4 px-5 pb-5">{children}</div>
    </details>
  );
}

const Options = ({ items }: { items: GiftItem[] }) =>
  [...new Set(items.map((i) => i.kind))].map((k) => (
    <optgroup key={k} label={k}>
      {items.filter((i) => i.kind === k).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.price})</option>)}
    </optgroup>
  ));

export function AdminShopTools({ items, count, codes, sales, today }: { items: GiftItem[]; count: number; codes: Code[]; sales: Sale[]; today: string }) {
  return (
    <>
      <GiftAll items={items} count={count} />
      <Codes codes={codes} today={today} />
      <Sales sales={sales} items={items} today={today} />
    </>
  );
}

function GiftAll({ items, count }: { items: GiftItem[]; count: number }) {
  const { act, pending, box } = useAct();
  const [amount, setAmount] = useState("");
  const [item, setItem] = useState("");
  const [note, setNote] = useState("");
  // едно и също натискане не раздава два пъти; нов ключ чак след успех
  const [key, setKey] = useState("");
  const n = num(amount);
  const gift = items.find((i) => i.id === item);
  const people = `${count} ${count === 1 ? "спотър" : "спотъри"}`;
  const reset = () => (setAmount(""), setItem(""), setKey(""));
  return (
    <Panel title="🎁 Подарък за всички" lead={`Всички одобрени без теб: ${people}`}>
      {box}
      <label className="block text-sm font-semibold">
        Пожелание (не е задължително)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Честита Нова година!" className={field} />
      </label>
      <label className="block text-sm font-semibold">
        Монети за всеки
        <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" maxLength={5} className={field} />
      </label>
      <button
        type="button"
        disabled={pending || !n || !count}
        onClick={() => {
          const k = key || crypto.randomUUID();
          setKey(k);
          act(`Да дам по ${n} монети на ${people}? Общо ${n * count}. Не може да се върне наведнъж.`, async () => {
            const r = await adminAllAction({ coins: n, note, key: k });
            if ("error" in r && r.error === "twice") setKey("");
            return "error" in r ? r : { ok: true, text: `Готово: по ${n} монети на ${r.people} души.` };
          }, reset);
        }}
        className={main}
      >
        🪙 Дай на всички
      </button>
      <label className="block text-sm font-semibold">
        Или предмет за всеки
        <select value={item} onChange={(e) => setItem(e.target.value)} className={field}>
          <option value="">Избери…</option>
          <Options items={items} />
        </select>
      </label>
      <button
        type="button"
        disabled={pending || !gift || !count}
        onClick={() =>
          gift &&
          act(`Да подаря „${gift.name}“ на всички, които го нямат? Не може да се върне.`, async () => {
            const r = await adminAllAction({ item: gift.id, note });
            return "error" in r ? r : { ok: true, text: `Подарено: „${gift.name}“ на ${r.people} души.` };
          }, reset)
        }
        className={main}
      >
        🎁 Подари на всички
      </button>
      <p className="text-xs text-muted">Всеки получава известие с пожеланието. Който вече има предмета, се прескача.</p>
    </Panel>
  );
}

function Codes({ codes, today }: { codes: Code[]; today: string }) {
  const { act, pending, box } = useAct();
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("");
  const [max, setMax] = useState("");
  const [until, setUntil] = useState("");
  return (
    <Panel title="🎟 Кодове за награда" lead="Който въведе кода в магазина, взима монети. Веднъж на човек.">
      {box}
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 block text-sm font-semibold">
          Код
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={24} placeholder="BURGAS2027" autoComplete="off" className={field} />
        </label>
        <label className="block text-sm font-semibold">
          Монети
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" maxLength={5} className={field} />
        </label>
        <label className="block text-sm font-semibold">
          За колко души
          <input value={max} onChange={(e) => setMax(e.target.value)} inputMode="numeric" maxLength={6} placeholder="без край" className={field} />
        </label>
        <label className="col-span-2 block text-sm font-semibold">
          Важи до (включително)
          <input type="date" value={until} min={today} onChange={(e) => setUntil(e.target.value)} className={field} />
        </label>
      </div>
      <button
        type="button"
        disabled={pending || code.trim().length < 4 || !num(amount) || !until || (max.trim() !== "" && !num(max))}
        onClick={() =>
          act(`Да пусна ли код ${code.trim()} за ${num(amount)} монети?`, async () => {
            const r = await adminCodeAddAction({ code, amount: num(amount), max: max.trim() ? num(max) : null, until });
            return "error" in r ? r : { ok: true, text: `Кодът ${code.trim()} е пуснат. Въвежда се в Магазин → „Имаш код?“.` };
          }, () => (setCode(""), setAmount(""), setMax(""), setUntil("")))
        }
        className={main}
      >
        Пусни кода
      </button>
      {codes.length > 0 && (
        <ul className="divide-y divide-line text-sm">
          {codes.map((c) => (
            <li key={c.code} className={`flex items-center justify-between gap-3 py-2.5 ${c.on ? "" : "text-muted"}`}>
              <span className="min-w-0">
                <b className="block break-all">{c.code}</b>
                <span className="text-muted">🪙 {c.amount} · взет {c.used}{c.max ? ` от ${c.max}` : ""} · {c.on ? "до" : "свърши"} {c.until}</span>
              </span>
              {c.on && (
                <button type="button" disabled={pending} onClick={() => act(`Да спра ли код ${c.code}?`, async () => {
                  const r = await adminCodeStopAction(c.code);
                  return "error" in r ? r : { ok: true, text: `Кодът ${c.code} е спрян.` };
                })} className="shrink-0 rounded-lg border border-line px-3 py-1.5 font-semibold">Спри</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Sales({ sales, items, today }: { sales: Sale[]; items: GiftItem[]; today: string }) {
  const { act, pending, box } = useAct();
  const [percent, setPercent] = useState("");
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState("");
  const [all, setAll] = useState(true);
  const [pick, setPick] = useState<string[]>([]);
  const [tell, setTell] = useState(true);
  const p = num(percent);
  const paid = items.filter((i) => i.price > 0);
  return (
    <Panel title="🏷 Намаления" lead="В магазина се виждат старата и новата цена.">
      {box}
      <label className="block text-sm font-semibold">
        Колко процента надолу
        <input value={percent} onChange={(e) => setPercent(e.target.value)} inputMode="numeric" maxLength={2} placeholder="30" className={field} />
      </label>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <label className="block text-sm font-semibold">
          От
          <input type="date" value={from} min={today} onChange={(e) => setFrom(e.target.value)} className={field} />
        </label>
        <label className="block text-sm font-semibold">
          До (включително)
          <input type="date" value={until} min={from || today} onChange={(e) => setUntil(e.target.value)} className={field} />
        </label>
      </div>
      <fieldset className="space-y-2 text-sm">
        <legend className="mb-1 font-semibold">За кои предмети</legend>
        <label className="flex items-center gap-2"><input type="radio" name="sale-what" checked={all} onChange={() => setAll(true)} className="size-4 accent-sea-500" /> Целият магазин</label>
        <label className="flex items-center gap-2"><input type="radio" name="sale-what" checked={!all} onChange={() => setAll(false)} className="size-4 accent-sea-500" /> Само избрани{!all && ` (${pick.length})`}</label>
        {!all && (
          <div className="max-h-64 space-y-3 overflow-y-auto overscroll-contain rounded-xl border border-line p-3">
            {[...new Set(paid.map((i) => i.kind))].map((k) => (
              <div key={k}>
                <p className="mb-1 font-semibold text-muted">{k}</p>
                {paid.filter((i) => i.kind === k).map((i) => (
                  <label key={i.id} className="flex items-center gap-2 py-1.5">
                    <input type="checkbox" checked={pick.includes(i.id)} onChange={(e) => setPick(e.target.checked ? [...pick, i.id] : pick.filter((x) => x !== i.id))} className="size-4 accent-sea-500" />
                    <span className="min-w-0 flex-1">{i.name}</span>
                    <span className="num text-muted">{p >= 5 && p <= 90 && <s className="mr-1">{i.price}</s>}{p >= 5 && p <= 90 ? Math.ceil((i.price * (100 - p)) / 100) : i.price}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        )}
      </fieldset>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-sea-500" />
        <span>
          <b>Прати известие и имейл на всички</b>
          <span className="block text-muted">{from > today ? "Тръгват сутринта, когато намалението започне (след 9:00)." : "Тръгват веднага, щом го пуснеш."}</span>
        </span>
      </label>
      <button
        type="button"
        disabled={pending || !p || !from || !until || (!all && !pick.length)}
        onClick={() =>
          act(`Да пусна ли -${p}% за ${all ? "целия магазин" : `${pick.length} предмета`}?${tell ? ` ${from > today ? "Когато започне, всички" : "Всички веднага"} ще получат известие и имейл.` : " Без известие и имейл."}`, async () => {
            const r = await adminSaleAddAction({ percent: p, from, until, items: all ? null : pick, announce: tell });
            return "error" in r ? r : { ok: true, text: `Намалението -${p}% е записано.` };
          }, () => (setPercent(""), setUntil(""), setPick([])))
        }
        className={main}
      >
        Пусни намалението
      </button>
      {sales.length > 0 && (
        <ul className="divide-y divide-line text-sm">
          {sales.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <b>-{s.percent}%</b> <span className={s.state === "now" ? "font-semibold text-run" : "text-muted"}>{s.state === "now" ? "тече" : "предстои"}</span>
                <span className="block text-muted">{s.what} · {s.when}{s.told && ` · 📣 ${s.told}`}</span>
              </span>
              <button type="button" disabled={pending} onClick={() => act(`Да спра ли намалението -${s.percent}%?`, async () => {
                const r = await adminSaleStopAction(s.id);
                return "error" in r ? r : { ok: true, text: "Намалението е спряно." };
              })} className="shrink-0 rounded-lg border border-line px-3 py-1.5 font-semibold">Спри</button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">Ако две намаления се застъпят, важи по-голямото.</p>
    </Panel>
  );
}
