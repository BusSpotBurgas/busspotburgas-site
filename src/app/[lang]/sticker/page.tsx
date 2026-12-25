import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Suspense } from "react";
import { PrintButton } from "@/components/Collect";
import { hasLocale, type Locale } from "@/lib/i18n";

const SITE = "https://busspotburgas.netlify.app";

// Цветове: QR (тъмно), рамка, фон
const THEMES = {
  sea: { bg: "Синьо", en: "Blue", dark: "#0E2A3B", frame: "#0B6FA4", paper: "#FFFFFF", accent: "#0B6FA4" },
  black: { bg: "Черно", en: "Black", dark: "#000000", frame: "#000000", paper: "#FFFFFF", accent: "#000000" },
  red: { bg: "Червено", en: "Red", dark: "#5A0B0B", frame: "#C62828", paper: "#FFFFFF", accent: "#C62828" },
  green: { bg: "Зелено", en: "Green", dark: "#0B3D1E", frame: "#2E7D32", paper: "#FFFFFF", accent: "#2E7D32" },
  gold: { bg: "Златно", en: "Gold", dark: "#3B2A05", frame: "#C9A227", paper: "#FFF8E1", accent: "#A67C00" },
  night: { bg: "Тъмно", en: "Dark", dark: "#0E2A3B", frame: "#0E2A3B", paper: "#FFFFFF", accent: "#0E2A3B" },
} as const;
type Theme = keyof typeof THEMES;

// Размер на стикера (мм) и колко се събират на A4 (190 × 277 мм с полета)
const SIZES = { s: { mm: 50, bg: "Малък 5 см", en: "Small 5 cm" }, m: { mm: 65, bg: "Среден 6,5 см", en: "Medium 6.5 cm" }, l: { mm: 90, bg: "Голям 9 см", en: "Large 9 cm" }, xl: { mm: 140, bg: "Плакат 14 см", en: "Poster 14 cm" } } as const;
type Size = keyof typeof SIZES;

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

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Sticker({ lang, searchParams }: { lang: Locale; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const bg = lang !== "en";
  const bus = str(sp.bus).replace(/\D/g, "").slice(0, 6);
  const theme: Theme = str(sp.color) in THEMES ? (str(sp.color) as Theme) : "sea";
  const size: Size = str(sp.size) in SIZES ? (str(sp.size) as Size) : "m";
  const own = str(sp.text).replace(/\s+/g, " ").trim().slice(0, 40);
  const sheet = sp.sheet === "1";
  const th = THEMES[theme];
  const mm = SIZES[size].mm;
  const perRow = Math.max(1, Math.floor((190 + 4) / (mm + 4)));
  const rows = Math.max(1, Math.floor((277 + 4) / (mm + 4)));
  const count = sheet ? perRow * rows : 1;

  const url = bus ? `${SITE}/${lang}/bus/${bus}` : `${SITE}/${lang}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: th.dark, light: th.paper } });
  const title = own || (bus ? (bg ? `Снимки на автобус ${bus}` : `Photos of bus ${bus}`) : bg ? "Снимай автобусите на Бургас 📸" : "Photograph Burgas buses 📸");

  // Шрифтът е спрямо размера на стикера, за да изглежда еднакво при всеки размер
  const one = (
    <div
      className="flex aspect-square flex-col items-center justify-between rounded-[8%] border-[0.45em] p-[6%] text-center [break-inside:avoid]"
      style={{ borderColor: th.frame, background: th.paper, color: th.dark, width: `${mm}mm`, fontSize: `${mm * 0.2}pt` }}
    >
      <div className="flex items-center gap-[0.35em]">
        <svg viewBox="0 0 64 64" className="size-[1.9em]" aria-hidden="true">
          <rect width="64" height="64" rx="15" fill={th.frame} />
          <rect x="14" y="13" width="36" height="34" rx="7" fill="#fff" />
          <rect x="18" y="18" width="28" height="13" rx="3" fill={th.frame} />
          <rect x="18" y="36" width="7" height="4" rx="2" fill={th.frame} />
          <rect x="39" y="36" width="7" height="4" rx="2" fill={th.frame} />
          <rect x="18" y="47" width="8" height="5" rx="2" fill="#fff" />
          <rect x="38" y="47" width="8" height="5" rx="2" fill="#fff" />
        </svg>
        <span className="font-display text-[1.1em] font-extrabold leading-none tracking-tight">
          busspot<span style={{ color: th.accent }}>burgas</span>
        </span>
      </div>
      <div className="w-[60%]" dangerouslySetInnerHTML={{ __html: qr }} />
      <div className="leading-tight">
        <p className="font-display text-[0.85em] font-extrabold">{title}</p>
        <p className="mt-[0.15em] text-[0.55em] font-semibold" style={{ color: th.accent }}>
          busspotburgas.netlify.app
        </p>
      </div>
    </div>
  );

  const field = "rounded-lg border border-line bg-surface px-3 py-2 text-sm";
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 print:max-w-none print:p-0">
      <div className="space-y-3 print:hidden">
        <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{bg ? "Стикер с QR код" : "Sticker with QR code"}</h1>
        <p className="text-muted">
          {bg
            ? "Направи си стикер по свой вкус и го разпечатай. Който сканира кода, отива направо в сайта – или на страницата на колата, ако напишеш номер."
            : "Make your own sticker and print it. Scanning the code opens the site – or a bus page if you enter a number."}
        </p>
        <form action={`/${lang}/sticker`} className="grid grid-cols-1 gap-3 rounded-card border border-line bg-surface p-4 shadow-card sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium">{bg ? "Номер на кола (по желание)" : "Bus number (optional)"}</span>
            <input name="bus" defaultValue={bus} inputMode="numeric" placeholder="2953" className={`${field} w-full`} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">{bg ? "Твой надпис (по желание)" : "Your text (optional)"}</span>
            <input name="text" defaultValue={own} maxLength={40} placeholder={bg ? "напр. Сканирай ме! 🚌" : "e.g. Scan me! 🚌"} className={`${field} w-full`} />
          </label>
          <fieldset className="text-sm sm:col-span-2">
            <legend className="mb-1 font-medium">{bg ? "Цвят" : "Colour"}</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(THEMES) as Theme[]).map((k) => (
                <label key={k} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 py-1.5 has-[:checked]:border-sea-500 has-[:checked]:bg-sea-50">
                  <input type="radio" name="color" value={k} defaultChecked={k === theme} className="sr-only" />
                  <span className="inline-block size-4 rounded-full border border-black/10" style={{ background: THEMES[k].frame }} />
                  {bg ? THEMES[k].bg : THEMES[k].en}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="text-sm sm:col-span-2">
            <legend className="mb-1 font-medium">{bg ? "Размер" : "Size"}</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(SIZES) as Size[]).map((k) => (
                <label key={k} className="cursor-pointer rounded-full border border-line px-3 py-1.5 has-[:checked]:border-sea-500 has-[:checked]:bg-sea-50">
                  <input type="radio" name="size" value={k} defaultChecked={k === size} className="sr-only" />
                  {bg ? SIZES[k].bg : SIZES[k].en}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="sheet" value="1" defaultChecked={sheet} className="accent-sea-500" />
            {bg ? "Цял лист A4 – колкото се събират" : "Full A4 sheet – as many as fit"}
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" className="rounded-xl bg-sea-500 px-5 py-2.5 font-semibold text-white hover:bg-sea-600">
              {bg ? "Покажи" : "Show"}
            </button>
            <PrintButton label={bg ? "🖨 Печат" : "🖨 Print"} />
          </div>
        </form>
        <p className="text-xs text-muted">
          {bg
            ? `Съвет: печатай на самозалепваща хартия A4 и в настройките на печата избери „Действителен размер“ (100%). ${sheet ? `На лист: ${count} стикера.` : ""}`
            : `Tip: print on A4 sticker paper at 100% scale. ${sheet ? `Per sheet: ${count}.` : ""}`}
        </p>
      </div>
      <div className="overflow-x-auto print:overflow-visible">
        <div className={sheet ? "flex flex-wrap gap-[4mm] print:w-[190mm]" : "flex justify-center print:justify-start"}>
          {Array.from({ length: count }, (_, i) => (
            <div key={i}>{one}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
