"use client";

import { useState } from "react";
import { fmt } from "@/lib/fmt";
import type { LinePlaces } from "@/lib/photo-map";

export type Spot = "stop" | "street" | "";

const OTHER = "__other";
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const bare = (s: string) => s.trim().toLowerCase().replace(/^(бул|ул)(\.\s*|\s+)/, "");
/** „b1“, „15a“ на латиница → както са линиите в разписанията */
const lineKey = (s: string) =>
  s.replace(/\s+/g, "").toUpperCase().replace(/[ABTHO]/g, (c) => ({ A: "А", B: "Б", T: "Т", H: "Н", O: "О" })[c] ?? c);

/** За стара чернова без отметка: спирка ли е записаното място */
export const spotOf = (place: string, stops: string[]): Spot => (!place.trim() ? "" : stops.some((s) => same(s, place)) ? "stop" : "street");

type T = Record<
  | "spotAsk" | "spotStop" | "spotStreet" | "spotStreetHint" | "stopPick" | "stopOwn" | "stopBy" | "stopOther" | "stopPh"
  | "streetPick" | "streetOwn" | "streetOther" | "streetPh" | "backToList" | "spotOff",
  string
>;

/** 🚏 На спирка → спирките на линията. 🛣 Не е на спирка → улиците, по които минава. */
export function PlacePicker({ t, input, line, detour, spot, place, stops, streets, linePlaces, onChange }: {
  t: T;
  input: string;
  line: string;
  detour: boolean;
  spot: Spot;
  place: string;
  stops: string[];
  streets: string[];
  linePlaces: LinePlaces;
  onChange: (spot: Spot, place: string) => void;
}) {
  const [typing, setTyping] = useState(false);
  const id = Object.keys(linePlaces).find((k) => lineKey(k) === lineKey(line));
  const route = id ? linePlaces[id] : undefined;
  const own = spot === "stop" ? route?.stops ?? [] : route?.streets ?? [];
  const by = spot === "stop" ? route?.by ?? [] : [];
  const listed = own.includes(place) || by.includes(place);
  // Без позната линия или при променен маршрут няма от какво да се избира – пише се с подсказки
  const canList = own.length > 0 && !detour;
  const free = !canList || typing || (place !== "" && !listed);
  const all = spot === "stop" ? stops : streets;
  // познато място, през което тази линия не минава
  const off = canList && !listed && all.some((s) => same(s, place)) && (spot === "stop" || /^(бул|ул)\./.test(place));

  const pick = (s: Spot) => {
    if (s === spot) return;
    setTyping(false);
    onChange(s, "");
  };
  // „стефан стамболов“ → „бул. Стефан Стамболов“, за да се знае, че е улицата, а не спирката
  const tidy = () => {
    const hit = all.find((s) => same(s, place)) ?? (spot === "street" ? all.find((s) => bare(s) === bare(place)) : undefined);
    if (hit && hit !== place) onChange(spot, hit);
  };

  return (
    <fieldset className="space-y-3">
      <legend className="mb-1.5 text-sm font-medium">{t.spotAsk}</legend>
      <div className="grid grid-cols-2 gap-2">
        {(["stop", "street"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={spot === s}
            onClick={() => pick(s)}
            className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${spot === s ? "border-sea-500 bg-sea-500 text-white" : "border-line hover:border-sea-300"}`}
          >
            {s === "stop" ? `🚏 ${t.spotStop}` : `🛣️ ${t.spotStreet}`}
          </button>
        ))}
      </div>
      {spot === "" && <p className="text-xs text-muted">🛣️ {t.spotStreet}: {t.spotStreetHint}</p>}

      {spot !== "" && !free && (
        <select
          className={input}
          value={place}
          aria-label={spot === "stop" ? t.stopPick : t.streetPick}
          onChange={(e) => {
            if (e.target.value === OTHER) {
              setTyping(true);
              onChange(spot, "");
            } else onChange(spot, e.target.value);
          }}
        >
          <option value="">{spot === "stop" ? t.stopPick : t.streetPick}</option>
          <optgroup label={fmt(spot === "stop" ? t.stopOwn : t.streetOwn, { line: id ?? "" })}>
            {own.map((s) => <option key={s} value={s}>{s}</option>)}
          </optgroup>
          {by.length > 0 && (
            <optgroup label={t.stopBy}>
              {by.map((s) => <option key={s} value={s}>{s}</option>)}
            </optgroup>
          )}
          <option value={OTHER}>{spot === "stop" ? t.stopOther : t.streetOther}</option>
        </select>
      )}

      {spot !== "" && free && (
        <div className="space-y-1.5">
          <input
            className={input}
            value={place}
            maxLength={80}
            list={`bsb-${spot}`}
            autoComplete="off"
            aria-label={spot === "stop" ? t.spotStop : t.spotStreet}
            placeholder={spot === "stop" ? t.stopPh : t.streetPh}
            onChange={(e) => {
              setTyping(true);
              onChange(spot, e.target.value);
            }}
            onBlur={tidy}
          />
          <datalist id={`bsb-${spot}`}>{all.map((s) => <option key={s} value={s} />)}</datalist>
          {off && <p className="rounded-lg border border-amber-400/60 bg-amber-400/15 p-2.5 text-xs text-ink">⚠️ {fmt(t.spotOff, { line: id ?? "" })}</p>}
          {canList && (
            <button type="button" onClick={() => { setTyping(false); onChange(spot, ""); }} className="py-1 text-xs font-semibold text-sea-600 hover:underline">
              ← {fmt(t.backToList, { line: id ?? "" })}
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}
