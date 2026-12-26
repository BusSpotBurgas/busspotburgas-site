"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { answerRatingAction, askRatingAction, decideRatingAction, ratingVotersAction, type Voter } from "@/lib/rating-actions";

/** none – нищо; holder/open – чака титуляря/админа; refused – отказано; granted – разрешено */
export type RatingAccessState = { status: "none" | "holder" | "open" | "refused" | "granted" | "admin"; minutes: number | null };
export type RatingAsk = { id: number; name: string };

const main = "min-h-11 rounded-xl bg-sea-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sea-600 disabled:opacity-60";
const quiet = "min-h-11 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold transition hover:border-sea-300 disabled:opacity-60";

function errText(e: string, bg: boolean) {
  const T: Record<string, [string, string]> = {
    not_approved: ["Профилът ти още чака одобрение.", "Your profile is still waiting for approval."],
    rate_limit: ["Изпрати доста искания днес. Опитай утре.", "Too many requests today. Try tomorrow."],
    no_access: ["Времето за гледане изтече.", "Your viewing time is over."],
    no_holder: ["Колата няма титуляр. Попитай админа.", "This bus has no holder. Ask the admin."],
    gone: ["Някой вече е отговорил на това искане.", "Someone has already answered this request."],
  };
  return (T[e] ?? ["Не стана. Опитай пак.", "That did not work. Try again."])[bg ? 0 : 1];
}

/** „Кой е оценил тази кола?“ – под оценките на страницата на колата. */
export function RatingAccess({ fleet, lang, isHolder, hasHolder, access, asks }: { fleet: string; lang: string; isHolder: boolean; hasHolder: boolean; access: RatingAccessState; asks: RatingAsk[] }) {
  const bg = lang !== "en";
  const router = useRouter();
  const [sent, setSent] = useState<"holder" | "open">();
  const [err, setErr] = useState<string>();
  const [list, setList] = useState<Voter[]>();
  const [left, setLeft] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const status = sent ?? access.status;
  const timed = list !== undefined && left !== null;

  useEffect(() => {
    if (!timed) return;
    const id = setInterval(() => setLeft((s) => (s === null ? null : Math.max(0, s - 1))), 1000);
    return () => clearInterval(id);
  }, [timed]);

  const over = timed && left === 0;

  const ask = (to: "admin" | "holder") =>
    start(async () => {
      setErr(undefined);
      const r = await askRatingAction(fleet, to).catch(() => ({ error: "generic" }));
      if ("error" in r) return setErr(errText(r.error, bg));
      if (r.state === "no_holder") return setErr(errText("no_holder", bg));
      if (r.state === "holder" || r.state === "open") setSent(r.state);
      else router.refresh();
    });
  const show = () =>
    start(async () => {
      setErr(undefined);
      const r = await ratingVotersAction(fleet).catch(() => ({ error: "generic" }));
      if ("error" in r) return setErr(errText(r.error, bg));
      setLeft(r.seconds);
      setList(r.voters);
    });

  const askAdmin = isHolder ? (bg ? "👁 Поискай да видиш кой е оценил" : "👁 Ask to see who rated") : bg ? "Попитай админа" : "Ask the admin";

  return (
    <div className="space-y-3">
      <p className="font-semibold">{bg ? "Кой е оценил?" : "Who rated?"}</p>

      {asks.map((a) => (
        <HolderAnswer key={a.id} ask={a} fleet={fleet} bg={bg} />
      ))}

      {list && !over ? (
        <>
          {left !== null && (
            <p className="rounded-lg bg-canvas px-3 py-2 text-sm">
              ⏳ {bg ? "Списъкът се скрива след" : "Hidden in"} <b className="tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>
            </p>
          )}
          {list.length === 0 && <p className="text-sm text-muted">{bg ? "Още никой не е оценил тази кола." : "Nobody has rated this bus yet."}</p>}
          <ul className="divide-y divide-line text-sm">
            {list.map((v, i) => (
              <li key={i} className="py-2">
                <p className="flex items-baseline justify-between gap-3">
                  <b className="min-w-0 break-words">{v.name ?? "—"}</b>
                  <span className="shrink-0 tabular-nums"><span className="text-stop">★</span> {((v.look + v.comfort + v.sound) / 3).toFixed(1)}</span>
                </p>
                <p className="text-xs text-muted">
                  {bg ? "Външен вид" : "Look"} {v.look} · {bg ? "Комфорт" : "Comfort"} {v.comfort} · {bg ? "Звук" : "Sound"} {v.sound} · {new Date(v.rated_at).toLocaleDateString(bg ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia" })}
                </p>
              </li>
            ))}
          </ul>
        </>
      ) : status === "admin" || (status === "granted" && !over) ? (
        <div className="space-y-2">
          {access.minutes !== null && (
            <p className="text-sm text-muted">{bg ? `Имаш разрешение за ${access.minutes} минути. Времето тръгва, като отвориш списъка.` : `You may look for ${access.minutes} minutes. The time starts when you open the list.`}</p>
          )}
          <button type="button" disabled={pending} onClick={show} className={main}>{bg ? "👁 Покажи кой е оценил" : "👁 Show who rated"}</button>
        </div>
      ) : (
        <>
          {over && <p className="text-sm text-muted">{errText("no_access", bg)}</p>}
          {status === "open" && <p role="status" className="rounded-lg bg-canvas px-3 py-2 text-sm">⏳ {bg ? "Искането е при админа. Ще получиш известие." : "The admin has your request. You will get a notification."}</p>}
          {status === "holder" && <p role="status" className="rounded-lg bg-canvas px-3 py-2 text-sm">⏳ {bg ? "Искането е при титуляря. Ако е съгласен, решава админът." : "The holder has your request. If they agree, the admin decides."}</p>}
          {status === "refused" && <p className="text-sm text-muted">{bg ? "Последното ти искане е отказано." : "Your last request was refused."}</p>}
          {status !== "open" && (
            <>
              {status === "none" && <p className="text-sm text-muted">{isHolder ? (bg ? "Това е твоя кола. Админът решава дали и за колко време да видиш имената." : "This is your bus. The admin decides if and for how long you can see the names.") : bg ? "Имената не се показват на всички. Можеш да попиташ." : "Names are not shown to everyone. You can ask."}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={pending} onClick={() => ask("admin")} className={status === "holder" ? quiet : main}>{askAdmin}</button>
                {!isHolder && hasHolder && status !== "holder" && (
                  <button type="button" disabled={pending} onClick={() => ask("holder")} className={quiet}>{bg ? "Попитай титуляря" : "Ask the holder"}</button>
                )}
              </div>
            </>
          )}
        </>
      )}
      {err && <p role="alert" className="text-sm text-scrapped">{err}</p>}
    </div>
  );
}

/** Титулярят отговаря на друг спотър. */
function HolderAnswer({ ask, fleet, bg }: { ask: RatingAsk; fleet: string; bg: boolean }) {
  const [done, setDone] = useState<string>();
  const [pending, start] = useTransition();
  const go = (yes: boolean) =>
    start(async () => {
      const r = await answerRatingAction(ask.id, fleet, yes).catch(() => ({ error: "generic" }));
      setDone("error" in r ? errText(r.error, bg) : yes ? (bg ? "Съгласие дадено. Сега решава админът." : "You agreed. Now the admin decides.") : bg ? "Отказано." : "Refused.");
    });
  return (
    <div className="space-y-2 rounded-xl border border-sea-300 bg-canvas p-3 text-sm">
      <p className="break-words"><b>{ask.name}</b> {bg ? "иска да види кой е оценил твоята кола. Съгласен/а ли си?" : "wants to see who rated your bus. Do you agree?"}</p>
      {done ? <p role="status" className="font-semibold">{done}</p> : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => go(true)} className={main}>{bg ? "Да, може" : "Yes"}</button>
          <button type="button" disabled={pending} onClick={() => go(false)} className={quiet}>{bg ? "Не" : "No"}</button>
        </div>
      )}
    </div>
  );
}

/** Админ: за колко време. */
export function DecideRating({ id, fleet, granted = false }: { id: number; fleet: string; granted?: boolean }) {
  const router = useRouter();
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const go = (what: string) =>
    start(async () => {
      const r = await decideRatingAction(id, fleet, what).catch(() => ({ error: "generic" }));
      if ("error" in r) setErr(errText(r.error, true));
      router.refresh();
    });
  if (granted) return <button type="button" disabled={pending} onClick={() => go("no")} className="min-h-11 rounded-xl bg-scrapped/10 px-4 text-sm font-semibold text-scrapped disabled:opacity-60">Спри достъпа</button>;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">За колко време да вижда?</p>
      <div className="grid grid-cols-4 gap-2">
        {["5", "10", "15", "20"].map((m) => (
          <button key={m} type="button" disabled={pending} onClick={() => go(m)} className="min-h-11 rounded-xl border border-line bg-canvas text-sm font-semibold hover:border-sea-300 disabled:opacity-60">{m} мин</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={pending} onClick={() => go("forever")} className="min-h-11 rounded-xl bg-run text-sm font-semibold text-white disabled:opacity-60">Завинаги</button>
        <button type="button" disabled={pending} onClick={() => go("no")} className="min-h-11 rounded-xl bg-scrapped/10 text-sm font-semibold text-scrapped disabled:opacity-60">Не може</button>
      </div>
      {err && <p role="alert" className="text-sm text-scrapped">{err}</p>}
    </div>
  );
}
