"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelRequestAction, createRequestAction } from "@/lib/request-actions";

const TXT = {
  bg: {
    title: "📣 Поискай снимка",
    fleet: "Номер на колата (напр. 3921)",
    text: "Какво да се снима? (напр. „с новата реклама“, „отвътре“, „нощем“)",
    send: "Пусни заявката",
    sent: "Заявката е пусната ✔",
    errors: {
      login: "Влез в профила си.",
      bus: "Няма кола с такъв номер.",
      short: "Напиши какво да се снима.",
      too_many: "Можеш да имаш най-много 3 отворени заявки.",
      duplicate: "Вече имаш отворена заявка за тази кола.",
      not_approved: "Профилът ти още не е одобрен.",
      generic: "Нещо се обърка. Опитай пак.",
    },
    cancel: "Откажи",
    confirmCancel: "Да откажа ли заявката?",
  },
  en: {
    title: "📣 Request a photo",
    fleet: "Bus number (e.g. 3921)",
    text: "What should be photographed? (e.g. “with the new ad”, “inside”, “at night”)",
    send: "Post request",
    sent: "Request posted ✔",
    errors: {
      login: "Log in first.",
      bus: "There is no bus with that number.",
      short: "Write what should be photographed.",
      too_many: "You can have at most 3 open requests.",
      duplicate: "You already have an open request for this bus.",
      not_approved: "Your profile is not approved yet.",
      generic: "Something went wrong. Try again.",
    },
    cancel: "Cancel",
    confirmCancel: "Cancel this request?",
  },
};
const tx = (lang: string) => (lang === "en" ? TXT.en : TXT.bg);
const input = "w-full min-w-0 rounded-lg border border-line bg-canvas px-3 py-2";

export function RequestForm({ lang, fleet: initial = "" }: { lang: string; fleet?: string }) {
  const t = tx(lang);
  const router = useRouter();
  const [fleet, setFleet] = useState(initial);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-2 rounded-card border border-line bg-surface p-4 shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await createRequestAction(fleet, text);
          if ("error" in r) return setMsg({ ok: false, text: t.errors[r.error] });
          setText("");
          setMsg({ ok: true, text: t.sent });
          router.refresh();
        });
      }}
    >
      <h2 className="font-display text-lg font-bold">{t.title}</h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <input value={fleet} onChange={(e) => setFleet(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder={t.fleet} aria-label={t.fleet} className={input} required />
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder={t.text} aria-label={t.text} className={input} required />
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-lg bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-40">
          {pending ? "…" : t.send}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

export function CancelRequest({ id, lang }: { id: number; lang: string }) {
  const t = tx(lang);
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        confirm(t.confirmCancel) &&
        start(async () => {
          await cancelRequestAction(id);
          router.refresh();
        })
      }
      className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-40"
    >
      {t.cancel}
    </button>
  );
}
