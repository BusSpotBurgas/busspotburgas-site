import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PaperBus } from "@/components/PaperBus";
import { getFleet } from "@/lib/fleet";
import { hasLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/paper">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "Paper bus" : "Автобус от хартия" };
}

export default async function PaperPage({ params, searchParams }: PageProps<"/[lang]/paper">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const bg = lang === "bg";
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10 print:m-0 print:max-w-none print:p-0">
      {/* мащабът е важен: листът е точно 277 × 190 мм */}
      <style>{`@media print { @page { size: A4 landscape; margin: 10mm; } .paper-sheet { width: 277mm !important; height: 190mm !important; break-after: page; print-color-adjust: exact; -webkit-print-color-adjust: exact; } }`}</style>
      <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1] print:hidden">{bg ? "Автобус от хартия" : "Paper bus"}</h1>
      <p className="mt-2 max-w-2xl text-muted print:hidden">
        {bg ? "Избери модел и номер, печатай, изрежи и сглоби. Размерите и цветовете са като на истинските автобуси в Бургас." : "Pick a model and number, print, cut and build. Sizes and colours follow the real Burgas buses."}
      </p>
      <Suspense fallback={<div className="mt-5 h-96 animate-pulse rounded-card bg-line print:hidden" />}>
        <Paper lang={lang} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Paper({ lang, searchParams }: { lang: string; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { bus } = await searchParams;
  const { vehicles } = await getFleet();
  return <PaperBus lang={lang} fleet={Object.fromEntries(vehicles.map((v) => [v.fleet_number, v.model_id]))} start={typeof bus === "string" ? bus.slice(0, 8) : ""} />;
}
