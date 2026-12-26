"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { answerMateAction, tagMatesAction, untagMateAction } from "@/lib/mate-actions";
import type { MateOption, MateState } from "@/lib/mates";
import { MAX_MATES } from "@/lib/photo-shared";
import { Avatar } from "./Avatar";
import { FormError } from "./ui";

const input = "block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-base outline-none transition placeholder:text-muted/60 focus:border-sea-400 focus:ring-4 focus:ring-sea-100";

/** Избор на хора по име: пишеш, докосваш, излизат като етикети. */
export function MatePicker({ options, value, onChange, lang, max = MAX_MATES }: { options: MateOption[]; value: string[]; onChange: (ids: string[]) => void; lang: string; max?: number }) {
  const bg = lang !== "en";
  const id = useId();
  const [q, setQ] = useState("");
  const find = q.trim().toLowerCase();
  const hits = find ? options.filter((o) => !value.includes(o.id) && o.name.toLowerCase().includes(find)).slice(0, 6) : [];
  const picked = value.map((v) => options.find((o) => o.id === v)).filter((o): o is MateOption => Boolean(o));
  return (
    <div className="space-y-2">
      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {picked.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => onChange(value.filter((x) => x !== o.id))} aria-label={bg ? `Махни ${o.name}` : `Remove ${o.name}`} className="flex min-h-11 items-center gap-2 rounded-full border border-sea-300 bg-sea-50 py-1 pl-1.5 pr-3 text-sm font-semibold text-ink">
                <Avatar url={o.avatar} name={o.name} size="size-8" />
                <span className="max-w-48 truncate">{o.name}</span>
                <span aria-hidden="true">✕</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {picked.length < max && (
        <>
          <input id={id} className={input} value={q} maxLength={40} autoComplete="off" aria-label={bg ? "Име на спотър" : "Spotter name"} placeholder={bg ? "Напиши име" : "Type a name"} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
          {hits.length > 0 && (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {hits.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => { onChange([...value, o.id]); setQ(""); }} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left font-semibold hover:bg-canvas">
                    <Avatar url={o.avatar} name={o.name} size="size-8" />
                    <span className="min-w-0 truncate">{o.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {find.length > 1 && hits.length === 0 && <p className="text-sm text-muted">{bg ? "Няма спотър с такова име." : "No spotter with that name."}</p>}
        </>
      )}
    </div>
  );
}

/** Отбелязаният човек отговаря под снимката. */
export function MateAnswer({ photoId, author, status, lang }: { photoId: string; author: string; status: MateState["status"]; lang: string }) {
  const bg = lang !== "en";
  const router = useRouter();
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const answer = (yes: boolean) => {
    setErr(undefined);
    start(async () => {
      const r = await answerMateAction(photoId, yes).catch(() => ({ error: "generic" }) as { ok?: boolean; error?: string });
      if (r.ok) router.refresh();
      else setErr(r.error === "gone" ? (bg ? "Отбелязването вече е махнато." : "You are no longer tagged on this photo.") : bg ? "Не се записа. Опитай пак." : "Not saved. Try again.");
    });
  };
  if (status !== "asked")
    return (
      <div id="mates" className="scroll-mt-24 text-sm text-muted">
        {status === "yes" ? (bg ? "🤝 Името ти е на тази снимка." : "🤝 Your name is on this photo.") : bg ? "🤝 Името ти не се вижда на тази снимка." : "🤝 Your name is not shown on this photo."}{" "}
        <button type="button" disabled={pending} onClick={() => answer(status !== "yes")} className="min-h-11 font-semibold text-sea-600 hover:underline disabled:opacity-60">
          {status === "yes" ? (bg ? "Махни го" : "Remove it") : bg ? "Сложи го" : "Show it"}
        </button>
        <FormError message={err} />
      </div>
    );
  return (
    <section id="mates" className="scroll-mt-24 rounded-card border border-sea-300 bg-sea-50 p-4">
      <h2 className="font-display text-lg font-bold">🤝 {bg ? "Снимахте ли заедно?" : "Were you there together?"}</h2>
      <p className="mt-1 text-[15px]">
        {bg ? `${author} казва, че сте били заедно. Ако потвърдиш, името ти ще се вижда до снимката, а тя ще е и в твоя профил.` : `${author} says you were there together. If you confirm, your name shows next to the photo and it appears on your profile.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => answer(true)} className="min-h-11 rounded-xl bg-sea-500 px-5 font-semibold text-white hover:bg-sea-600 disabled:opacity-60">
          {bg ? "Да, заедно бяхме" : "Yes, we were"}
        </button>
        <button type="button" disabled={pending} onClick={() => answer(false)} className="min-h-11 rounded-xl border border-line bg-surface px-5 font-semibold hover:bg-canvas disabled:opacity-60">
          {bg ? "Не" : "No"}
        </button>
      </div>
      <FormError message={err} />
    </section>
  );
}

/** Авторът вижда кого е отбелязал и може да добави или махне човек. */
export function MateEditor({ photoId, mates, options, lang }: { photoId: string; mates: MateState[]; options: MateOption[]; lang: string }) {
  const bg = lang !== "en";
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const shown = mates.filter((m) => m.status !== "no");
  const left = MAX_MATES - mates.length;
  const run = (work: () => Promise<{ ok?: boolean; error?: string }>) => {
    setErr(undefined);
    start(async () => {
      const r = await work().catch(() => ({ error: "generic" }) as { ok?: boolean; error?: string });
      if (r.ok) {
        setPicked([]);
        router.refresh();
      } else setErr(r.error === "nobody" ? (bg ? "Този човек не може да бъде отбелязан." : "This person cannot be tagged.") : bg ? "Не се записа. Опитай пак." : "Not saved. Try again.");
    });
  };
  return (
    <details className="rounded-card border border-line bg-surface p-4 shadow-card" open={shown.some((m) => m.status === "asked")}>
      <summary className="cursor-pointer font-semibold">🤝 {bg ? "С кого снима" : "Who was with you"}{shown.length > 0 && ` (${shown.length})`}</summary>
      <div className="mt-3 space-y-3">
        {shown.length > 0 && (
          <ul className="divide-y divide-line">
            {shown.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-1">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{m.name}</span>
                  <span className={`block text-sm ${m.status === "yes" ? "text-run" : "text-muted"}`}>{m.status === "yes" ? (bg ? "Потвърдено" : "Confirmed") : bg ? "Чака се отговор" : "Waiting for an answer"}</span>
                </span>
                <button type="button" disabled={pending} onClick={() => run(() => untagMateAction(photoId, m.id))} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-muted hover:text-scrapped disabled:opacity-60">
                  {bg ? "Махни" : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        )}
        {left > 0 && (
          <>
            <MatePicker options={options.filter((o) => !mates.some((m) => m.id === o.id))} value={picked} onChange={setPicked} lang={lang} max={left} />
            <p className="text-sm text-muted">{bg ? "Питаме човека. Името излиза, щом потвърди. Точките са твои." : "We ask them first. The name shows once they confirm. You keep the points."}</p>
            {picked.length > 0 && (
              <button type="button" disabled={pending} onClick={() => run(() => tagMatesAction(photoId, picked))} className="min-h-11 rounded-xl bg-sea-500 px-5 font-semibold text-white hover:bg-sea-600 disabled:opacity-60">
                {bg ? "Попитай" : "Ask"}
              </button>
            )}
          </>
        )}
        <FormError message={err} />
      </div>
    </details>
  );
}
