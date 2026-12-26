"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Dictionary } from "@/lib/i18n";
import { judgeSecondLookAction } from "@/lib/photo-actions";
import type { AppealRow } from "@/lib/photos";
import { FormError } from "./ui";

/** 👀 Молба за втори поглед в опашката: снимката, защо е отказана, какво казва спотърът и решението. */
export function AppealItem({ a, t, lang }: { a: AppealRow; t: Pick<Dictionary, "reasons" | "kinds" | "upload">; lang: string }) {
  const bg = lang !== "en";
  const router = useRouter();
  const [note, setNote] = useState("");
  const [night, setNight] = useState(false);
  const [rain, setRain] = useState(false);
  const [err, setErr] = useState<string>();
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  const p = a.photo;
  const judge = (yes: boolean) => {
    setErr(undefined);
    start(async () => {
      const r = await judgeSecondLookAction(p.id, yes, note, { night, rain }).catch(() => ({ error: "generic" }) as { ok?: boolean; error?: string });
      if (r.ok) {
        setGone(true);
        router.refresh();
      } else if (r.error === "same_admin") setErr(bg ? "Ти отказа тази снимка. Решава друг админ." : "You rejected this photo. Another admin decides.");
      else if (r.error === "gone") setErr(bg ? "Молбата вече е решена или снимката е променена. Презареди страницата." : "Already decided, or the photo has changed. Reload the page.");
      else setErr(t.upload.errors.generic);
    });
  };
  if (gone) return null;
  return (
    <li className="space-y-3 py-4 first:pt-0 last:pb-0">
      {p.preview && (
        <a href={p.preview} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg bg-night">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.preview} alt="" loading="lazy" className="mx-auto max-h-[60vh] w-auto" />
        </a>
      )}
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="num text-2xl font-bold">{p.vehicles?.fleet_number}</span>
        <span className="text-muted">
          {t.kinds[p.kind]} · {t.upload.line} {p.line} · {p.place}
        </span>
      </p>
      <p className="text-scrapped">
        {bg ? "Отказана" : "Rejected"}
        {a.by ? (bg ? ` от ${a.by}` : ` by ${a.by}`) : ""}: {p.reject_reason ? t.reasons[p.reject_reason] : "—"}
        {p.reject_note ? ` – ${p.reject_note}` : ""}
      </p>
      <blockquote className="break-words rounded-lg bg-canvas p-3">
        <b>{p.author_name}:</b> „{a.text}“
      </blockquote>
      {a.mine ? (
        <p className="font-semibold text-muted">{bg ? "Ти отказа тази снимка, затова решава друг админ." : "You rejected this photo, so another admin decides."}</p>
      ) : (
        <>
          <input
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            aria-label={bg ? "Бележка до спотъра" : "Note to the spotter"}
            placeholder={bg ? "Бележка до спотъра (по желание)" : "Note to the spotter (optional)"}
            className="block w-full rounded-lg border border-line bg-surface px-3 py-2 text-base outline-none focus:border-sea-400"
          />
          <div className="flex flex-wrap gap-x-5">
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={night} onChange={(e) => setNight(e.target.checked)} className="size-5 accent-sea-500" /> 🌙 {bg ? "Нощна" : "Night"}
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={rain} onChange={(e) => setRain(e.target.checked)} className="size-5 accent-sea-500" /> 🌧 {bg ? "Дъждовна" : "Rain"}
            </label>
          </div>
          <FormError message={err} />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => judge(true)} className="min-h-11 rounded-lg bg-run px-4 font-semibold text-white disabled:opacity-60">
              {bg ? "Одобри снимката" : "Approve the photo"}
            </button>
            <button type="button" disabled={pending} onClick={() => judge(false)} className="min-h-11 rounded-lg bg-scrapped/10 px-4 font-semibold text-scrapped disabled:opacity-60">
              {bg ? "Остави отказа" : "Keep it rejected"}
            </button>
          </div>
        </>
      )}
    </li>
  );
}
