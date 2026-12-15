import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Suspense } from "react";
import { LogoMark } from "@/components/Logo";
import { PrintButton } from "@/components/Collect";
import { hasLocale, type Locale } from "@/lib/i18n";

const SITE = "https://busspotburgas.netlify.app";

export async function generateMetadata({ params }: PageProps<"/[lang]/sticker">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "Sticker with QR code" : "Стикер с QR код" };
}

export default async function StickerPage({ params, searchParams }: PageProps<"/[lang]/sticker">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-8" />}>
      <Sticker lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

async function Sticker({ lang, searchParams }: { lang: Locale; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const bus = typeof sp.bus === "string" ? sp.bus.replace(/\D/g, "").slice(0, 6) : "";
  const sheet = sp.sheet === "1";
  const bg = lang !== "en";
  const url = bus ? `${SITE}/${lang}/bus/${bus}` : `${SITE}/${lang}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0E2A3B", light: "#FFFFFF" } });
  const one = (
    <div className="flex aspect-square w-full flex-col items-center justify-between rounded-[1.2rem] border-[3px] border-sea-500 bg-white p-[6%] text-center text-[#0E2A3B] [break-inside:avoid]">
      <div className="flex items-center gap-[6%]">
        <LogoMark className="size-[2.2em]" />
        <span className="font-display text-[1.25em] font-extrabold leading-none tracking-tight">
          busspot<span className="text-sea-500">burgas</span>
        </span>
      </div>
      <div className="w-[62%]" dangerouslySetInnerHTML={{ __html: qr }} />
      <div className="leading-tight">
        <p className="font-display text-[1em] font-extrabold">
          {bus ? (bg ? `Снимки на автобус ${bus}` : `Photos of bus ${bus}`) : bg ? "Снимай автобусите на Бургас 📸" : "Photograph Burgas buses 📸"}
        </p>
        <p className="mt-[2%] text-[0.7em] font-semibold text-sea-700">busspotburgas.netlify.app</p>
      </div>
    </div>
  );
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 print:max-w-none print:p-0">
      <div className="space-y-3 print:hidden">
        <h1 className="font-display text-3xl font-extrabold">🏷 {bg ? "Стикер с QR код" : "Sticker with QR code"}</h1>
        <p className="text-muted">
          {bg
            ? "Разпечатай и залепи – на спирка, стълб или в автобус (с разрешение). Който сканира кода, отива направо в сайта. Ако напишеш номер на кола, кодът води до нейната страница."
            : "Print it and stick it up. Scanning the code opens the site – or a bus page if you enter a bus number."}
        </p>
        <form action={`/${lang}/sticker`} className="flex flex-wrap items-center gap-2">
          <input name="bus" defaultValue={bus} inputMode="numeric" placeholder={bg ? "Номер на кола (по желание)" : "Bus number (optional)"} className="w-56 rounded-lg border border-line bg-surface px-3 py-2" />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="sheet" value="1" defaultChecked={sheet} className="accent-sea-500" />
            {bg ? "Цял лист A4 (12 стикера)" : "Full A4 sheet (12 stickers)"}
          </label>
          <button type="submit" className="rounded-lg bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600">
            {bg ? "Покажи" : "Show"}
          </button>
          <PrintButton label={bg ? "🖨 Печат" : "🖨 Print"} />
        </form>
        <p className="text-xs text-muted">{bg ? "Съвет: печатай на самозалепваща хартия (етикети A4). Стикерът е 6,5 × 6,5 см при цял лист." : "Tip: print on A4 sticker paper."}</p>
      </div>
      {sheet ? (
        <div className="grid grid-cols-3 gap-[4mm] text-[11px] print:w-[190mm] print:text-[10pt]">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i}>{one}</div>
          ))}
        </div>
      ) : (
        <div className="mx-auto w-full max-w-sm text-[18px] print:w-[90mm] print:text-[13pt]">{one}</div>
      )}
    </div>
  );
}
