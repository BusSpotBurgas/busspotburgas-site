"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ErrorKind } from "@/lib/report-error";
import { clearErrorAction } from "@/lib/site-error-actions";
import { FormError } from "./ui";

export type ErrorRow = { day: string; hash: string; kind: ErrorKind; page: string; message: string; at: string; device: string; app: boolean; version: string; hits: number; last_at: string };

const KIND: Record<ErrorKind, string> = {
  page: "Страницата не се отвори",
  script: "Нещо на страницата спря да работи",
  server: "Сървърът даде грешка",
  map: "Грешка в лайв картата",
};
const PAGES: Record<string, string> = {
  "/": "Начална", "/upload": "Качване", "/live": "Лайв карта", "/fleet": "Автопарк", "/bus/[номер]": "Страница на кола", "/bus/[number]": "Страница на кола", "/photo/[id]": "Снимка", "/spotter/[id]": "Профил на спотър",
  "/me": "Моят профил", "/me/photos": "Моите снимки", "/settings": "Настройки", "/notifications": "Известия", "/messages": "Съобщения", "/shop": "Магазин", "/login": "Вход", "/map": "Карта на снимките", "/updates": "Какво ново",
};
const when = (iso: string) => new Date(iso).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const times = (n: number) => (n === 1 ? "1 път" : `${n} пъти`);

/** 🧯 Грешките при хората, най-скорошните отгоре (само за админи). */
export function ErrorsView({ lang, title, today, rows, failed }: { lang: string; title: string; today: string; rows: ErrorRow[]; failed: boolean }) {
  const groups = [...new Set(rows.map((r) => r.hash))]
    .map((hash) => {
      const r = rows.filter((x) => x.hash === hash).sort((a, b) => b.last_at.localeCompare(a.last_at));
      const devices = [...new Map(r.map((x) => [`${x.device}|${x.app}`, { name: x.device || "Непознат", app: x.app, hits: 0 }])).entries()].map(([k, d]) => ({ ...d, hits: r.filter((x) => `${x.device}|${x.app}` === k).reduce((s, x) => s + x.hits, 0) }));
      return { ...r[0], hits: r.reduce((s, x) => s + x.hits, 0), today: r.filter((x) => x.day === today).reduce((s, x) => s + x.hits, 0), first: r.map((x) => x.day).sort()[0], devices: devices.sort((a, b) => b.hits - a.hits) };
    })
    .sort((a, b) => b.last_at.localeCompare(a.last_at));
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">← {title}</Link>
      <div>
        <h1 className="font-display text-3xl font-extrabold">🧯 Какво се чупи</h1>
        <p className="mt-2 text-muted">Грешките при хората за последните 30 дни. Не се пази при кого са станали.</p>
      </div>
      {failed ? (
        <p className="rounded-card border border-line bg-surface p-5">Данните не се заредиха. Презареди страницата.</p>
      ) : groups.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">Няма записани грешки.</p>
      ) : (
        <ul className="space-y-3">
          {groups.map((g) => (
            <ErrorCard key={g.hash} g={g} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ErrorCard({ g }: { g: ErrorRow & { today: number; first: string; devices: { name: string; app: boolean; hits: number }[] } }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const text = `${KIND[g.kind]}\nСтраница: ${g.page}\nГрешка: ${g.message}\nКъде: ${g.at || "—"}\nУстройства: ${g.devices.map((d) => `${d.name}${d.app ? " (приложение)" : ""} ×${d.hits}`).join(", ")}\nПъти: ${g.hits}, последно ${when(g.last_at)}\nВерсия: ${g.version || "—"}`;
  return (
    <li className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words font-display text-lg font-bold">{PAGES[g.page] ?? g.page}</h2>
          <p className="text-[15px]">{KIND[g.kind]}</p>
        </div>
        <p className="shrink-0 text-right">
          <span className="num block text-2xl font-bold leading-none">{g.hits}</span>
          <span className="text-sm text-muted">{g.hits === 1 ? "път" : "пъти"}</span>
        </p>
      </div>
      <p className="mt-2 text-sm text-muted">
        Последно {when(g.last_at)}
        {g.today > 0 && <b className="font-semibold text-ink"> · днес {times(g.today)}</b>}
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {g.devices.slice(0, 6).map((d) => (
          <li key={`${d.name}${d.app}`} className="rounded-full bg-canvas px-2.5 py-1 text-sm">
            {d.name}
            {d.app && " · приложение"}
            {d.hits > 1 && <b className="font-semibold"> ×{d.hits}</b>}
          </li>
        ))}
        {g.devices.length > 6 && <li className="px-1 py-1 text-sm text-muted">и още {g.devices.length - 6}</li>}
      </ul>
      <p className="mt-3 break-words rounded-lg bg-canvas p-3 text-sm [overflow-wrap:anywhere]">{g.message}</p>
      <div className="mt-2 flex flex-wrap gap-x-5">
        <button type="button" onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => setErr("Не се копира."))} className="min-h-11 text-sm font-semibold text-sea-600 hover:underline">
          {copied ? "Копирано ✓" : "Копирай за поправка"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setErr(undefined);
            start(async () => {
              const r = await clearErrorAction(g.hash).catch(() => ({ ok: false }));
              if (r.ok) router.refresh();
              else setErr("Не се записа. Опитай пак.");
            });
          }}
          className="min-h-11 text-sm font-semibold text-muted hover:text-ink disabled:opacity-60"
        >
          Оправено
        </button>
      </div>
      <FormError message={err} />
    </li>
  );
}
