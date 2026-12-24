import Link from "next/link";
import { ViewTransition } from "react";
import { publicPhotoUrl, type PhotoRow } from "@/lib/photo-shared";

/**
 * Снимка с номер и автор (за галерии и „последни снимки“).
 * big – на компютър запълва височината на мястото си (голямата снимка на началната).
 * morph – при докосване снимката прелита до голямата страница; изключи го, ако една снимка може да е два пъти на страницата.
 */
export function PhotoCard({ p, lang, showNumber = true, former, morph = true, big = false }: { p: PhotoRow; lang: string; showNumber?: boolean; former: string; morph?: boolean; big?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src={publicPhotoUrl(p.id, "thumb")} alt="" loading="lazy" className={`aspect-video size-full rounded-2xl bg-canvas object-cover ${big ? "lg:absolute lg:inset-0 lg:aspect-auto" : ""}`} />;
  return (
    <Link href={`/${lang}/photo/${p.id}`} className={`group block rounded-card ${big ? "lg:flex lg:h-full lg:flex-col" : ""}`}>
      <div className={`relative ${big ? "lg:min-h-0 lg:flex-1" : ""}`}>
        {morph ? (
          <ViewTransition name={`photo-${p.id}`} share="shot" default="none">
            {img}
          </ViewTransition>
        ) : (
          img
        )}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-black/10 transition group-hover:ring-2 group-hover:ring-sea-500 dark:ring-white/10" />
        {p.bonuses?.includes("special") && (
          <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-white" title="Специален кадър">
            🌟
          </span>
        )}
      </div>
      <div className="mt-2.5 px-0.5">
        <p className="flex items-baseline justify-between gap-3">
          {showNumber && p.vehicles && <span className="num text-lg leading-tight">{p.vehicles.fleet_number}</span>}
          <span className={`truncate text-sm ${showNumber ? "text-muted" : "font-semibold"}`}>{p.author_name ?? former}</span>
        </p>
        <p className="mt-0.5 flex justify-between gap-3 text-[13px] text-muted">
          <span className="truncate">
            {[p.line, p.place].filter((x) => x && x !== "-").join(" · ")}
          </span>
          <span className="shrink-0">{new Date(p.created_at).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", { day: "numeric", month: "short", timeZone: "Europe/Sofia" })}</span>
        </p>
      </div>
    </Link>
  );
}
