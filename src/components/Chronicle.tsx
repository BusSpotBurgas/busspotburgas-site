"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addEventAction, deleteEventAction, reviewEventAction } from "@/lib/chronicle-actions";
import { EVENT_ICON, EVENT_KINDS, EVENT_LABEL, type EventKind } from "@/lib/chronicle-shared";

const ERR = {
  bg: { login: "Влез в профила си.", bus: "Няма такава кола.", short: "Напиши какво се е случило.", date: "Избери дата.", not_holder: "Само титулярите на колата могат да пишат в хрониката.", rate_limit: "Достатъчно за днес – опитай утре.", future_date: "Датата не може да е в бъдещето.", url: "Връзката трябва да започва с https://", generic: "Нещо се обърка. Опитай пак." },
  en: { login: "Log in first.", bus: "No such bus.", short: "Write what happened.", date: "Pick a date.", not_holder: "Only the bus holders can write in the chronicle.", rate_limit: "Enough for today – try tomorrow.", future_date: "The date cannot be in the future.", url: "The link must start with https://", generic: "Something went wrong. Try again." },
};
const input = "min-w-0 rounded-lg border border-line bg-canvas px-3 py-2 text-sm";

export function EventForm({ fleet, lang, isAdmin }: { fleet: string; lang: string; isAdmin: boolean }) {
  const L = lang === "en" ? "en" : "bg";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [kind, setKind] = useState<EventKind>("repair");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [pending, start] = useTransition();
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 text-sm font-semibold text-sea-600 hover:underline">
        + {L === "bg" ? "Добави събитие в хрониката" : "Add an event to the chronicle"}
      </button>
    );
  return (
    <form
      className="mt-3 space-y-2 rounded-xl bg-canvas p-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await addEventAction(fleet, { date, kind, text, url });
          if ("error" in r) return setMsg({ ok: false, text: ERR[L][r.error] });
          setText("");
          setUrl("");
          setMsg({ ok: true, text: r.pending ? (L === "bg" ? "Изпратено – ще се покаже след одобрение от админ. ✔" : "Sent – it will show after an admin approves it. ✔") : L === "bg" ? "Добавено ✔" : "Added ✔" });
          router.refresh();
        });
      }}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${input} bg-surface`} required aria-label={L === "bg" ? "Дата" : "Date"} />
        <select value={kind} onChange={(e) => setKind(e.target.value as EventKind)} className={`${input} bg-surface`}>
          {EVENT_KINDS.map((k) => (
            <option key={k} value={k}>
              {EVENT_ICON[k]} {EVENT_LABEL[L][k]}
            </option>
          ))}
        </select>
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={2} required placeholder={L === "bg" ? "Какво се случи? (напр. „Удар отзад, 2 седмици в ремонт“)" : "What happened?"} className={`${input} w-full bg-surface`} />
      <input
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        maxLength={500}
        placeholder={L === "bg" ? (kind === "accident" ? "🔗 Връзка за потвърждение – новина, пост… (по желание)" : "🔗 Връзка за потвърждение (по желание)") : "🔗 Confirmation link – news, post… (optional)"}
        className={`${input} w-full bg-surface`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-lg bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-40">
          {pending ? "…" : L === "bg" ? "Добави" : "Add"}
        </button>
        {!isAdmin && <span className="text-xs text-muted">{L === "bg" ? "Админ ще го прегледа преди да се покаже." : "An admin reviews it before it shows."}</span>}
        {msg && <span className={`text-sm ${msg.ok ? "text-run" : "text-red-600"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

/** Бутони за админа: одобри / откажи / изтрий. */
export function EventAdmin({ id, status, lang }: { id: number; status: string; lang: string }) {
  const bg = lang !== "en";
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<unknown>) => start(async () => { await fn(); router.refresh(); });
  return (
    <span className="inline-flex flex-wrap gap-2 text-xs font-semibold">
      {status === "pending" && (
        <>
          <button type="button" disabled={pending} onClick={() => act(() => reviewEventAction(id, true))} className="rounded bg-run px-2 py-0.5 text-white">✓ {bg ? "Одобри" : "Approve"}</button>
          <button type="button" disabled={pending} onClick={() => act(() => reviewEventAction(id, false))} className="rounded bg-scrapped/10 px-2 py-0.5 text-scrapped">✕ {bg ? "Откажи" : "Reject"}</button>
        </>
      )}
      <button type="button" disabled={pending} onClick={() => confirm(bg ? "Да изтрия ли събитието?" : "Delete this event?") && act(() => deleteEventAction(id))} className="text-red-600 hover:underline">
        {bg ? "Изтрий" : "Delete"}
      </button>
    </span>
  );
}
