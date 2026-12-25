"use client";

import Link from "next/link";
import { useDeferredValue, useRef, useState } from "react";

type Row = [id: number, slug: string, plates: string, no: string, since: number | null, end: number | null];

/** Търсене на стара кола по номер. Списъкът се тегли при първото докосване. */
export function OldFleetSearch({ lang, names }: { lang: "bg" | "en"; names: Record<string, string> }) {
  const bg = lang === "bg";
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const asked = useRef(false);
  const q = useDeferredValue(text).replace(/\D/g, "");

  const load = () => {
    if (asked.current) return;
    asked.current = true;
    setFailed(false);
    fetch("/old-fleet-index.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setRows)
      .catch(() => {
        asked.current = false;
        setFailed(true);
      });
  };

  const found = q.length >= 2 && rows ? rows.filter((r) => r[3].includes(q) || r[2].split(" → ").some((p) => p.replace(/\D/g, "").includes(q))) : [];
  return (
    <div className="max-w-xl">
      <label htmlFor="old-fleet-q" className="text-sm font-semibold">
        {bg ? "Търси стара кола по номер" : "Find a former bus by number"}
      </label>
      <input
        id="old-fleet-q"
        type="search"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        onFocus={load}
        onChange={(e) => {
          load();
          setText(e.target.value);
        }}
        placeholder={bg ? "Например 4093" : "For example 4093"}
        className="mt-1.5 min-h-12 w-full rounded-xl border border-line bg-surface px-4 text-base"
      />
      <div aria-live="polite">
        {failed && <p className="mt-2 text-sm text-muted">{bg ? "Списъкът не се зареди. Провери интернета и опитай пак." : "The list did not load. Check your connection and try again."}</p>}
        {q.length >= 2 && rows && !found.length && <p className="mt-2 text-sm text-muted">{bg ? "Няма стара кола с такъв номер." : "No former bus with this number."}</p>}
        {found.length > 0 && (
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {found.slice(0, 12).map(([id, slug, plates, no, since, end]) => (
              <li key={id}>
                <Link href={`/${lang}/history/${slug}#k${id}`} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 hover:bg-canvas">
                  <span>
                    <b className="tabular-nums">{plates}</b>
                    {no && !plates.replace(/\D/g, "").includes(no) && <span className="text-muted"> № {no}</span>}
                    <span className="block text-sm text-muted">{names[slug]}</span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-muted">{[since, end].filter(Boolean).join("–")}</span>
                </Link>
              </li>
            ))}
            {found.length > 12 && <li className="px-4 py-2 text-sm text-muted">{bg ? `И още ${found.length - 12}. Напиши повече цифри.` : `${found.length - 12} more. Type more digits.`}</li>}
          </ul>
        )}
      </div>
    </div>
  );
}
