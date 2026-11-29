"use client";

import { useState } from "react";
import { BusSilhouette } from "./BusSilhouette";
import type { Silhouette } from "@/lib/fleet";

export type ModelStat = {
  id: string;
  name: string;
  type: string;
  since: string | null;
  color: string;
  silhouette: Silhouette;
  length: string;
  total: number;
  active: number;
  photographed: number;
  photos: number;
  rating: { look: number; comfort: number; sound: number; rarity: number; votes: number } | null;
};
type T = {
  pick: string; type: string; since: string; length: string; total: string; active: string; photographed: string; photos: string;
  look: string; comfort: string; sound: string; rarity: string; votes: string; ratings: string; none: string; note: string;
};

/** Сравнение на 2–3 модела един до друг; най-доброто число в реда е маркирано. */
export function ModelCompare({ models, t }: { models: ModelStat[]; t: T }) {
  const [ids, setIds] = useState(() => models.slice(0, 3).map((m) => m.id));
  const chosen = ids.map((id) => models.find((m) => m.id === id)).filter((m): m is ModelStat => !!m);
  const num = (label: string, get: (m: ModelStat) => number | null, fmt: (v: number) => string = String) => {
    const vals = chosen.map(get);
    const max = Math.max(...vals.map((v) => v ?? -Infinity));
    const allSame = vals.every((v) => v === vals[0]);
    return (
      <tr key={label} className="border-t border-line">
        <th className="py-2.5 pr-2 text-left text-sm font-medium text-muted">{label}</th>
        {vals.map((v, i) => (
          <td key={i} className={`py-2.5 text-center font-semibold ${v !== null && v === max && chosen.length > 1 && !allSame ? "text-[#2fae4e]" : ""}`}>
            {v === null ? "—" : fmt(v)}
          </td>
        ))}
      </tr>
    );
  };
  const txt = (label: string, get: (m: ModelStat) => string) => (
    <tr key={label} className="border-t border-line">
      <th className="py-2.5 pr-2 text-left text-sm font-medium text-muted">{label}</th>
      {chosen.map((m) => (
        <td key={m.id} className="py-2.5 text-center text-sm">{get(m)}</td>
      ))}
    </tr>
  );
  const star = (v: number) => `${v.toFixed(1)} ★`;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {ids.map((id, i) => (
          <label key={i} className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold uppercase text-muted">{t.pick} {i + 1}</span>
            <select
              value={id}
              onChange={(e) => setIds((x) => x.map((y, j) => (j === i ? e.target.value : y)))}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="overflow-x-auto rounded-card border border-line bg-surface p-4 shadow-card">
        <table className="w-full min-w-[520px] table-fixed">
          <thead>
            <tr>
              <th className="w-[26%]" />
              {chosen.map((m) => (
                <th key={m.id} className="px-1 pb-3 align-bottom">
                  <span className="mx-auto mb-2 grid h-14 w-24 place-items-center rounded-lg" style={{ background: `${m.color}1a` }}>
                    <BusSilhouette kind={m.silhouette} color={m.color} className="w-20" />
                  </span>
                  <span className="block font-display text-sm font-bold leading-tight">{m.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {txt(t.type, (m) => m.type)}
            {txt(t.since, (m) => m.since ?? "—")}
            {txt(t.length, (m) => m.length)}
            {num(t.total, (m) => m.total)}
            {num(t.active, (m) => m.active)}
            {num(t.photographed, (m) => (m.total ? Math.round((m.photographed / m.total) * 100) : 0), (v) => `${v}%`)}
            {num(t.photos, (m) => m.photos)}
            {chosen.some((m) => m.rating) && (
              <tr>
                <th colSpan={chosen.length + 1} className="pt-4 text-left font-display text-sm font-bold">⭐ {t.ratings}</th>
              </tr>
            )}
            {chosen.some((m) => m.rating) && (
              <>
                {num(t.look, (m) => m.rating?.look ?? null, star)}
                {num(t.comfort, (m) => m.rating?.comfort ?? null, star)}
                {num(t.sound, (m) => m.rating?.sound ?? null, star)}
                {num(t.rarity, (m) => m.rating?.rarity ?? null, star)}
                {num(t.votes, (m) => m.rating?.votes ?? null)}
              </>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">{t.note}</p>
    </div>
  );
}
