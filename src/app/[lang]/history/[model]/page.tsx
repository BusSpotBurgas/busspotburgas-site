import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BusSilhouette } from "@/components/BusSilhouette";
import { HashFocus } from "@/components/HashFocus";
import { hasLocale } from "@/lib/i18n";
import { FATE, firstYear, getOldModel, lastYear, period, type OldCar } from "@/lib/old-fleet";

type Props = PageProps<"/[lang]/history/[model]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, model } = await params;
  const m = getOldModel(model);
  return m ? { title: lang === "bg" ? m.bg : m.en } : {};
}

export default function OldModelPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-10" />}>
      <OldModel params={params} />
    </Suspense>
  );
}

async function OldModel({ params }: { params: Props["params"] }) {
  const { lang, model } = await params;
  if (!hasLocale(lang)) notFound();
  const m = getOldModel(model);
  if (!m) notFound();
  const bg = lang === "bg";
  const fates = Object.entries(Object.groupBy(m.cars, (c) => c.fate)).map(([k, v]) => [FATE[k as OldCar["fate"]][bg ? 0 : 1], v.length] as const).sort((a, b) => b[1] - a[1]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Link href={`/${lang}/history`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {bg ? "История" : "History"}
      </Link>
      <div className="mt-4 grid grid-cols-1 items-center gap-5 sm:grid-cols-[minmax(0,20rem)_1fr]">
        <div className="grid aspect-[2/1] place-items-center rounded-2xl" style={{ background: `linear-gradient(160deg, ${m.color}14, ${m.color}2e)` }}>
          <BusSilhouette kind={m.silhouette} color={m.color} className="w-3/4" />
        </div>
        <div>
          <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{bg ? m.bg : m.en}</h1>
          <p className="mt-2 tabular-nums text-muted">
            {[m.cars.length === 1 ? (bg ? "1 кола" : "1 bus") : `${m.cars.length} ${bg ? "коли" : "buses"}`, period(firstYear(m), lastYear(m), bg)].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 text-sm">{fates.map(([name, n]) => `${name}: ${n}`).join(" · ")}</p>
        </div>
      </div>
      <HashFocus />
      <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {m.cars.map((c) => {
          const years = period(c.since, c.end, bg);
          const extraNo = c.no && !c.plates.some((p) => p.replace(/\D/g, "") === c.no) ? c.no : null;
          const facts = [
            c.from && (bg ? `Преди това: ${c.from[0]}` : `Previously: ${c.from[1]}`),
            c.to && (bg ? `После: ${c.to[0]}` : `Later: ${c.to[1]}`),
            ...c.extra.map((x) => x[bg ? 0 : 1]),
          ].filter(Boolean);
          return (
            <li key={c.id} id={`k${c.id}`} className="scroll-mt-24 rounded-card border border-line bg-surface p-4 shadow-card data-found:border-sea-500 data-found:ring-2 data-found:ring-sea-500 max-lg:[contain-intrinsic-size:auto_110px] max-lg:[content-visibility:auto]">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="num text-lg leading-tight">{c.plates.at(-1)}</h2>
                {years && <span className="shrink-0 text-sm font-semibold tabular-nums">{years}</span>}
              </div>
              {c.plates.length > 1 && (
                <p className="text-[13px] tabular-nums text-muted">
                  {bg ? "Преди: " : "Formerly: "}
                  {c.plates.slice(0, -1).join(", ")}
                </p>
              )}
              <p className="mt-1 text-[13px] text-muted">{[c.type !== m.en && c.type, c.built && (bg ? `произведена ${c.built}` : `built ${c.built}`), extraNo && `№ ${extraNo}`].filter(Boolean).join(" · ")}</p>
              {facts.length > 0 && <p className="mt-1 text-sm">{facts.join(" · ")}</p>}
              <p className="mt-1 text-sm font-medium">
                {FATE[c.fate][bg ? 0 : 1]}
                {c.fate === "scrapped" && c.scrap ? ` ${bg ? `през ${c.scrap}` : `in ${c.scrap}`}` : ""}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-10 text-xs text-muted">
        {bg ? "По данни от " : "Data from "}
        <a href="https://busphoto.eu/" target="_blank" rel="noopener" className="font-semibold underline">busphoto.eu</a>
      </p>
    </div>
  );
}
