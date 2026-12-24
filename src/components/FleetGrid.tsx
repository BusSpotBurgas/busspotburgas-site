"use client";

import Link from "next/link";
import { startTransition, useEffect, useState } from "react";
import { publicPhotoUrl } from "@/lib/photo-shared";
import type { Model, Vehicle, VehicleStatus } from "@/lib/fleet";
import { BusSilhouette } from "./BusSilhouette";

type Labels = {
  all: string;
  beFirst: string;
  count: string;
  photos: string;
  status: Record<VehicleStatus, string>;
};

const STATUS_DOT: Record<VehicleStatus, string> = {
  run: "bg-run",
  new: "bg-new",
  stop: "bg-stop",
  service: "bg-[#7C3AED]",
  off: "bg-off",
  scrapped: "bg-scrapped",
};

const FIRST = 24;
const STEP = 48;

/**
 * Карти на колите с филтър по модел.
 * Първо се рисуват 24 карти, а останалите се добавят сами на части – иначе телефонът „замръзва“ при отваряне.
 */
export function FleetGrid({
  models,
  vehicles,
  labels,
  lang,
}: {
  models: Model[];
  vehicles: Vehicle[];
  labels: Labels;
  lang: "bg" | "en";
}) {
  const [filter, setFilter] = useState<string>("all");
  const byId = Object.fromEntries(models.map((m) => [m.id, m]));
  const [limit, setLimit] = useState(FIRST);
  const shown = filter === "all" ? vehicles : vehicles.filter((v) => v.model_id === filter);
  const total = vehicles.length;

  useEffect(() => {
    if (limit >= total) return;
    // като преход – докосванията са с предимство пред рисуването
    const id = setTimeout(() => startTransition(() => setLimit((n) => n + STEP)), 80);
    return () => clearTimeout(id);
  }, [limit, total]);

  return (
    <div>
      {/* По един силует на модел; картите го показват с <use> */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        {models.map((m) => (
          <symbol key={m.id} id={`bus-${m.id}`} viewBox="0 0 220 80">
            <BusSilhouette kind={m.silhouette} color={m.color} />
          </symbol>
        ))}
      </svg>
      <div className="-mx-5 mb-6 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:px-0 pb-1 [scrollbar-width:none]">
        <Chip active={filter === "all"} onClick={() => setFilter("all")}>
          {labels.all} <span className="opacity-60">{vehicles.length}</span>
        </Chip>
        {models.map((m) => (
          <Chip key={m.id} active={filter === m.id} onClick={() => setFilter(m.id)} color={m.color}>
            {m.name.replace("Solaris Urbino III", "Urbino")}{" "}
            <span className="opacity-60">{vehicles.filter((v) => v.model_id === m.id).length}</span>
          </Chip>
        ))}
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-8">
        {shown.slice(0, limit).map((v) => {
          const m = byId[v.model_id];
          return (
            <li key={v.fleet_number} className="max-lg:[contain-intrinsic-size:auto_210px] max-lg:[content-visibility:auto]">
              <Link
                href={`/${lang}/bus/${v.fleet_number}`}
                className="group block rounded-card"
              >
              {v.cover ? (
                <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-canvas ring-1 ring-black/10 transition group-hover:ring-2 group-hover:ring-sea-500 dark:ring-white/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={publicPhotoUrl(v.cover, "thumb")} alt="" loading="lazy" className="size-full object-cover" />
                </div>
              ) : (
              <div
                className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-2xl"
                style={{ background: `linear-gradient(160deg, ${m.color}14, ${m.color}29)` }}
              >
                <svg viewBox="0 0 220 80" className="w-3/4 opacity-90" aria-hidden="true">
                  <use href={`#bus-${m.id}`} />
                </svg>
                <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-semibold text-sea-600 shadow-sm sm:text-[11px]">
                  {labels.beFirst}
                </span>
              </div>
              )}
              <div className="px-0.5 pt-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="num text-xl leading-tight">{v.fleet_number}</span>
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: m.color }} title={m.name} />
                </div>
                <p className="truncate text-[13px] text-muted">{m.name}</p>
                <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink/80">
                  <span className={`size-2 rounded-full ${STATUS_DOT[v.status]}`} />
                  {labels.status[v.status]}
                  {v.photos > 0 && <span className="ml-auto num text-muted">{v.photos}</span>}
                </p>
                {v.owner && <p className="mt-1 truncate text-xs text-muted">👤 {v.owner}</p>}
                {v.photos > 0 && v.lastDays !== null && v.lastDays >= 30 && ["run", "new", "stop", "service"].includes(v.status) && (
                  <p className="mt-1 truncate rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800" title={labels.status[v.status]}>
                    ⏳ {lang === "en" ? `${v.lastDays} days without a photo` : `${v.lastDays} ${v.lastDays === 1 ? "ден" : "дни"} без снимка`}
                  </p>
                )}
              </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-muted" lang={lang}>
        {shown.length} {labels.count}
      </p>
    </div>
  );
}

function Chip({
  active,
  onClick,
  color,
  children,
}: {
  active: boolean;
  onClick: () => void;
  color?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
        active ? "border-sea-500 bg-sea-500 text-white" : "border-line bg-surface text-ink hover:border-sea-300"
      }`}
    >
      {color && <span className="size-2.5 rounded-full ring-2 ring-white/70" style={{ background: color }} />}
      {children}
    </button>
  );
}
