"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Dictionary } from "@/lib/i18n";
import { approvePhotoAction, rejectPhotoAction, resolveClaimAction } from "@/lib/photo-actions";
import { BONUSES, BONUS_KEYS, REJECT_REASONS, type BonusKey, type PhotoRow, type RejectReason } from "@/lib/photo-shared";
import type { NoteGroup, QueueWarning } from "@/lib/photos";
import { fmt } from "@/lib/fmt";
import { AdminPhotoEditor } from "./AdminPhotoEditor";
import { addEventAction } from "@/lib/chronicle-actions";
import { FormError } from "./ui";
import type { OldNote } from "@/lib/old-check";

const isNote = (w: QueueWarning): w is OldNote => w.kind === "old_line" || w.kind === "line_gone";
const dmy = (day: string) => day.split("-").reverse().join(".");

export type QueueChallenge = { id: number; title: string; kind: string; param: string | null; points: number };

type T = Pick<Dictionary, "queue" | "reasons" | "kinds" | "upload" | "bonuses" | "bonusUi">;

const field = "rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-sea-400";

export function QueueItem({
  p,
  t,
  lang,
  ads = [],
  notes = [],
  challenges = {},
  prevAd = null,
}: {
  p: PhotoRow & { preview?: string; taken_at: string | null; warnings?: QueueWarning[] };
  t: T;
  lang: string;
  ads?: string[];
  notes?: NoteGroup[];
  challenges?: Record<number, QueueChallenge>;
  /** рекламата на последната одобрена снимка на същата кола */
  prevAd?: { ad: string | null; noAd: boolean } | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [night, setNight] = useState(false);
  const [rain, setRain] = useState(false);
  // 🎨 нова реклама → бонусът „първа снимка с нова реклама“ е отметнат предварително
  const [picked, setBonus] = useState<BonusKey[]>(p.new_ad ? ["new_ad"] : []);
  // ако при редакция стане „Без реклама“, бонусът за нова реклама отпада
  const bonus = p.ad ? picked : picked.filter((k) => k !== "new_ad");
  const [mode, setMode] = useState<"none" | "reject" | "edit" | "comment">("none");
  const [comment, setComment] = useState("");
  const [reason, setReason] = useState<RejectReason>("blurry");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string>();
  const [gone, setGone] = useState(false);
  const date = (s: string) => new Date(s).toLocaleString(lang === "bg" ? "bg-BG" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Sofia" });

  // 🎞 Снимана поне 5 години преди качването → отметката за стара снимка излиза отпред
  const day = p.shot_on ?? p.taken_at?.slice(0, 10) ?? null;
  const archive = day !== null && Date.parse(p.created_at) - Date.parse(day) > 5 * 365 * 864e5;
  const oldNotes = (p.warnings ?? []).filter(isNote);
  const warnings = (p.warnings ?? []).filter((w) => !isNote(w));

  const run = (fn: () => Promise<{ ok?: boolean; error?: string }>, hide = false) => {
    setErr(undefined);
    // Махаме я от опашката ВЕДНАГА – извън прехода, иначе React чака сървъра да свърши
    if (hide) setGone(true);
    start(async () => {
      const r = await fn().catch(() => ({ error: "generic" }) as { ok?: boolean; error?: string });
      if (r.ok) router.refresh();
      else {
        setGone(false);
        setErr(t.upload.errors[r.error as keyof typeof t.upload.errors] ?? t.upload.errors.generic);
      }
    });
  };

  if (gone) return null;

  return (
    <li className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {p.preview && (
        <a href={p.preview} target="_blank" rel="noreferrer" className="block bg-night">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.preview} alt="" loading="lazy" decoding="async" className="mx-auto max-h-[60vh] w-auto" />
        </a>
      )}
      <div className="space-y-3 p-4 text-sm">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="num text-2xl font-bold">{p.vehicles?.fleet_number}</span>
          <span className="text-muted">
            {t.kinds[p.kind]} · {t.upload.line} {p.line} · {p.place}
          </span>
        </div>
        <p className="text-muted">
          <b className="text-ink">{p.author_name}</b> · {t.queue.uploaded} {date(p.created_at)}
          {p.taken_at && <> · {t.queue.taken} {date(p.taken_at)}</>}
        </p>
        {p.new_ad && (
          <p className="rounded-lg border-2 border-violet-400 bg-violet-50 p-2 font-bold text-violet-900">
            🎨 {lang === "en" ? "NEW ADVERT" : "НОВА РЕКЛАМА"}: {p.ad}
            <span className="block text-xs font-normal">{lang === "en" ? "The “new advert” bonus is ticked for you. Holders get notified on approval." : "Бонусът „Първа снимка с нова реклама“ е отметнат. Титулярите ще получат известие при одобрение."}</span>
          </p>
        )}
        {p.breakdown && (
          <div className="rounded-lg border-2 border-red-400 bg-red-50 p-2 text-red-900">
            <p className="font-bold">🛠 {lang === "en" ? "BROKEN DOWN / TOWED" : "АВАРИЯ / НА БУКСИР"}{p.breakdown_note ? ` – „${p.breakdown_note}“` : ""}</p>
            <ChronicleQuick
              fleet={p.vehicles?.fleet_number ?? ""}
              date={p.shot_on ?? p.created_at.slice(0, 10)}
              kind="repair"
              text={`${lang === "en" ? "Broken down / towed" : "Авария / на буксир"}${p.breakdown_note ? ` – ${p.breakdown_note}` : ""}`}
              lang={lang}
            />
          </div>
        )}
        {prevAd && (() => {
          const now = p.no_ad ? null : p.ad;
          const before = prevAd.noAd ? null : prevAd.ad;
          const k = (x: string | null) => (x ?? "").toLowerCase().replace(/[„“"'\s.-]/g, "");
          if (k(now) === k(before) || (!now && !before)) return null;
          const label = (x: string | null) => x ?? (lang === "en" ? "no advert" : "без реклама");
          return (
            <div className="rounded-lg border border-sea-300 bg-sea-50 p-2 text-sea-900">
              <p className="font-semibold">🤖 {lang === "en" ? "Advert differs from the previous photo" : "Рекламата е различна от предишната снимка"}: <b>{label(before)}</b> → <b>{label(now)}</b></p>
              <ChronicleQuick
                fleet={p.vehicles?.fleet_number ?? ""}
                date={p.shot_on ?? p.created_at.slice(0, 10)}
                kind="ad"
                text={`${lang === "en" ? "Advert change" : "Смяна на реклама"}: ${label(before)} → ${label(now)}`}
                lang={lang}
              />
            </div>
          );
        })()}
        {p.detour && (
          <p className="rounded-lg border-2 border-amber-400 bg-amber-50 p-2 font-bold text-amber-900">
            🚧 {lang === "en" ? "Line on a CHANGED ROUTE" : "Линията е по ПРОМЕНЕН МАРШРУТ"} ({p.line}){p.detour_note ? ` – „${p.detour_note}“` : ""}
            <span className="block text-xs font-normal">{lang === "en" ? "The line/stop check is skipped for this photo." : "Проверката „линия/спирка“ е пропусната за тази снимка."}</span>
          </p>
        )}
        {(p.challenge_ids ?? []).map((id) => {
          const c = challenges[id];
          if (!c) return null;
          const norm = (x: string) => x.replace(/\s+/g, "").toUpperCase();
          const ok =
            c.kind === "vehicles" ? true
            : c.kind === "model" ? p.vehicles?.model_id === c.param
            : c.kind === "line" ? norm(p.line) === norm(c.param ?? "")
            : c.kind === "kind" ? p.kind === c.param
            : null;
          return (
            <p key={id} className={`rounded-lg border p-2 font-semibold ${ok === true ? "border-run/40 bg-run/5 text-run" : ok === false ? "border-scrapped/30 bg-scrapped/5 text-scrapped" : "border-amber-300 bg-amber-50 text-amber-800"}`}>
              🎯 {lang === "en" ? "Joins" : "Участва в"}: {c.title} (+{c.points}) ·{" "}
              {ok === true ? (lang === "en" ? "✅ matches" : "✅ отговаря") : ok === false ? (lang === "en" ? "❌ does not match" : `❌ не отговаря${c.kind === "line" ? ` (линия ${p.line})` : ""}`) : lang === "en" ? "🌙 tick “night” if it is" : "🌙 отбележи „нощна“, ако е"}
            </p>
          );
        })}
        {oldNotes.map((w) => (
          <p key={w.kind} className="rounded-lg border border-sea-300 bg-sea-400/15 p-2.5">
            {w.kind === "old_line" ? (
              <>
                🕰 <b>{lang === "en" ? `Former line ${w.line}` : `Стара линия ${w.line}`}</b>
                {lang === "en" ? " – it ran until 25 Nov 2016. " : " – карала е до 25.11.2016 г. "}
                <a href={`/${lang}/lines/old${w.page ? `/${encodeURIComponent(w.page)}` : ""}`} target="_blank" rel="noreferrer" className="font-semibold underline">
                  {w.page ? (lang === "en" ? "See its route" : "Виж маршрута ѝ") : lang === "en" ? "See the former lines" : "Виж старите линии"}
                </a>
              </>
            ) : (
              <>🕰 {lang === "en" ? `Line ${w.line} does not exist today. The photo is from ${dmy(w.date)}, so it may have run back then.` : `Линия ${w.line} днес я няма. Снимката е от ${dmy(w.date)} г. и тогава може да е карала.`}</>
            )}
          </p>
        ))}
        {warnings.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-scrapped/30 bg-scrapped/5 p-2.5 text-scrapped">
            {warnings.map((w, i) => (
              <li key={i}>
                ⚠️{" "}
                {w.kind === "no_line" && fmt(t.queue.warnNoLine, { line: w.line })}
                {w.kind === "not_on_line" && fmt(t.queue.warnNotOnLine, { line: w.line, stop: w.stop })}
                {w.kind === "no_trip" && fmt(t.queue.warnNoTrip, { line: w.line, time: w.time, near: w.near })}
                {w.kind === "no_day" && fmt(t.queue.warnNoDay, { line: w.line, date: w.day.split("-").reverse().join(".") })}
                {w.kind === "future" && fmt(t.queue.warnFuture, { date: w.date })}
                {w.kind === "similar" && (
                  <>
                    {fmt(t.queue.warnSimilar, { fleet: w.fleet, author: w.author })}{" "}
                    <a href={`/${lang}/photo/${w.photo_id}`} target="_blank" rel="noreferrer" className="font-semibold underline">
                      {t.queue.warnSimilarOpen}
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {(p.ad || p.description) && (
          <p className="whitespace-pre-line rounded-lg bg-canvas p-2">
            {p.ad && <>📢 {p.ad}{"\n"}</>}
            {p.description}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={night} onChange={(e) => setNight(e.target.checked)} className="accent-sea-500" /> 🌙 {t.queue.night}</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={rain} onChange={(e) => setRain(e.target.checked)} className="accent-sea-500" /> 🌧 {t.queue.rain}</label>
          {archive && (
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={bonus.includes("archive")} onChange={(e) => setBonus(e.target.checked ? [...bonus, "archive"] : bonus.filter((x) => x !== "archive"))} className="accent-sea-500" />
              🎞 {lang === "en" ? "Old photo" : "Стара снимка"} <span className="num text-xs font-semibold text-run">+{BONUSES.archive.pts}</span>
            </label>
          )}
        </div>

        <details className="rounded-xl border border-line bg-canvas p-3">
          <summary className="cursor-pointer font-semibold">
            ⭐ {t.bonusUi.title}
            {bonus.length > 0 && <span className="ml-2 text-run">+{bonus.reduce((s, k) => s + BONUSES[k].pts, 0)}</span>}
          </summary>
          <p className="mt-1 text-xs text-muted">{t.bonusUi.hint}</p>
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {BONUS_KEYS.map((k) => (
              <label key={k} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={bonus.includes(k)}
                  onChange={(e) => setBonus(e.target.checked ? [...bonus, k] : bonus.filter((x) => x !== k))}
                  className="accent-sea-500"
                />
                {BONUSES[k].icon} {t.bonuses[k]} <span className="num text-xs font-semibold text-run">+{BONUSES[k].pts}</span>
              </label>
            ))}
          </div>
        </details>

        <div className="flex flex-wrap gap-2">
          <button disabled={pending} onClick={() => run(() => approvePhotoAction(p.id, { night, rain }, bonus), true)} className="rounded-xl bg-run px-5 py-2.5 font-semibold text-white disabled:opacity-60">
            ✓ {t.queue.approve}
          </button>
          <button disabled={pending} onClick={() => setMode(mode === "comment" ? "none" : "comment")} className="rounded-xl border border-run/40 bg-run/10 px-4 py-2.5 font-semibold text-run">
            ✓💬 {t.queue.approveNote}
          </button>
          <button disabled={pending} onClick={() => setMode(mode === "reject" ? "none" : "reject")} className="rounded-xl bg-scrapped/10 px-5 py-2.5 font-semibold text-scrapped">
            ✕ {t.queue.reject}
          </button>
          <button disabled={pending} onClick={() => setMode(mode === "edit" ? "none" : "edit")} className="rounded-xl border border-line px-4 py-2.5 font-semibold">
            ✎ {t.queue.edit}
          </button>
        </div>

        {mode === "comment" && (
          <div className="space-y-2 rounded-xl bg-canvas p-3">
            <p className="text-xs text-muted">{t.queue.approveNoteHint}</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
              <input value={comment} maxLength={300} onChange={(e) => setComment(e.target.value)} placeholder={t.queue.approveNotePh} className={field} />
              <button
                disabled={pending || !comment.trim()}
                onClick={() => run(() => approvePhotoAction(p.id, { night, rain }, bonus, comment), true)}
                className="rounded-lg bg-run px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                ✓ {t.queue.approve}
              </button>
            </div>
          </div>
        )}

        {mode === "reject" && (
          <div className="grid grid-cols-1 gap-2 rounded-xl bg-canvas p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
            <select value={reason} onChange={(e) => setReason(e.target.value as RejectReason)} className={field} aria-label={t.queue.reason}>
              {REJECT_REASONS.map((r) => (
                <option key={r} value={r}>{t.reasons[r]}</option>
              ))}
            </select>
            <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder={t.queue.note} className={field} />
            <button disabled={pending} onClick={() => run(() => rejectPhotoAction(p.id, reason, note), true)} className="rounded-lg bg-scrapped px-4 py-2 font-semibold text-white">
              {t.queue.reject}
            </button>
            {notes.map((g) => (
              <div key={g.old ? "-" : g.name} className="flex flex-wrap items-center gap-1.5 sm:col-span-3">
                <span className="text-xs text-muted">
                  {t.queue.quickNotes} · <b className="text-ink">{g.mine ? t.queue.mine : g.old ? t.queue.older : g.name}</b>:
                </span>
                {g.notes.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setNote(n)}
                    className={`max-w-full break-words rounded-2xl border px-2.5 py-1 text-left text-xs ${note === n ? "border-scrapped bg-scrapped text-white" : "border-line bg-surface hover:border-scrapped/50"}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}

        {mode === "edit" && (
          <AdminPhotoEditor
            id={p.id}
            initial={{ fleet: p.vehicles?.fleet_number ?? "", line: p.line, kind: p.kind, place: p.place, ad: p.ad ?? "", noAd: !p.ad && Boolean(p.no_ad), description: p.description ?? "", shotOn: p.shot_on ?? "", also: (p.also_fleet ?? []).join(", "), lat: p.lat, lon: p.lon }}
            t={t}
            ads={ads}
            onDone={() => setMode("none")}
          />
        )}
        <FormError message={err} />
      </div>
    </li>
  );
}

export function ResolveClaim({ id, label }: { id: number; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() => start(async () => { await resolveClaimAction(id); router.refresh(); })}
      className="rounded-lg border border-line px-3 py-1 text-xs font-semibold hover:border-sea-300"
    >
      ✓ {label}
    </button>
  );
}

/** Един клик: запис в хрониката на колата (админът – одобрява се веднага) */
function ChronicleQuick({ fleet, date, kind, text, lang }: { fleet: string; date: string; kind: "repair" | "ad"; text: string; lang: string }) {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "err">("idle");
  const bg = lang !== "en";
  return (
    <button
      type="button"
      disabled={state === "busy" || state === "ok" || !fleet}
      onClick={async () => {
        setState("busy");
        const r = await addEventAction(fleet, { date, kind, text }).catch(() => ({ error: "generic" as const }));
        setState("error" in r ? "err" : "ok");
      }}
      className="mt-1.5 rounded-lg bg-white px-3 py-1 text-xs font-bold shadow-sm ring-1 ring-black/10 hover:bg-canvas disabled:opacity-70"
    >
      {state === "ok" ? (bg ? "✔ Добавено в хрониката" : "✔ Added to chronicle") : state === "err" ? (bg ? "Не стана – опитай пак" : "Failed – retry") : state === "busy" ? "…" : bg ? `📜 Добави в хрониката на ${fleet}: „${text}“` : `📜 Add to ${fleet} chronicle`}
    </button>
  );
}
