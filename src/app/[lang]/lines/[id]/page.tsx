import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DirectionBlock } from "@/components/LineDirection";
import { LineBadge } from "@/components/LineBadge";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { getLine, getLines } from "@/lib/lines";

export async function generateMetadata({ params }: PageProps<"/[lang]/lines/[id]">): Promise<Metadata> {
  const { lang, id } = await params;
  if (!hasLocale(lang)) return {};
  return { title: `${(await getDictionary(lang)).lines.line} ${decodeURIComponent(id)}` };
}

export default async function LinePage({ params }: PageProps<"/[lang]/lines/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-10" />}>
      <Line params={params} />
    </Suspense>
  );
}

async function Line({ params }: { params: PageProps<"/[lang]/lines/[id]">["params"] }) {
  const { lang, id } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, data, meta] = await Promise.all([getDictionary(lang), getLine(decodeURIComponent(id)), getLines()]);
  if (!data) notFound();
  const { line, directions } = data;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <Link href={`/${lang}/lines`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.lines.all}
      </Link>
      <div className="mt-4 flex items-center gap-4">
        <LineBadge id={line.id} kind={line.kind} size="lg" />
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t.lines.line} {line.id}
          </h1>
          <p className="text-muted">{line.name ?? t.lines.circular}</p>
        </div>
      </div>
      <Link href={`/${lang}/lines/map?line=${encodeURIComponent(line.id)}`} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-sea-600 px-4 font-semibold text-white hover:bg-sea-700">
        🗺️ {lang === "bg" ? "Виж маршрута на картата" : "See the route on the map"}
      </Link>
      {line.notes && (
        <p className="mt-5 rounded-card border border-sea-500/30 bg-sea-50 p-4 text-sm">{line.notes}</p>
      )}

      <div className="mt-8 space-y-10">
        {directions.map((d) => (
          <DirectionBlock key={d.direction} d={d} t={t} />
        ))}
      </div>

      {meta.importedAt && (
        <p className="mt-10 text-xs text-muted">
          {t.lines.source}: {meta.source ?? "Бургасбус"} · {t.lines.updated}{" "}
          {new Date(meta.importedAt).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB")}. {t.lines.disclaimer}
        </p>
      )}
    </div>
  );
}
