import type { Metadata, Viewport } from "next";
import { Inter, Sofia_Sans_Extra_Condensed, Unbounded } from "next/font/google";
import { notFound } from "next/navigation";
import { Footer, Header } from "@/components/Header";
import { BottomNav, BottomNavView } from "@/components/Nav";
import { Suspense } from "react";
import { ViewAsBar } from "@/components/ViewAs";
import { Presence } from "@/components/Presence";
import { AutoUpdate } from "@/components/AutoUpdate";
import { RegisterSW } from "@/components/RegisterSW";
import { LiveIntro } from "@/components/LiveIntro";
import { SiteNotices } from "@/components/SiteNotices";
import { Analytics } from "@/components/Analytics";
import { ErrorReporter } from "@/components/ErrorReporter";
import { Usage } from "@/components/Usage";
import { Snow } from "@/components/Xmas";
import { getDictionary, hasLocale, locales } from "@/lib/i18n";
import { CosmeticsProvider } from "@/components/Cosmetics";
import { getCosmetics } from "@/lib/cosmetics";
import "../globals.css";

const unbounded = Unbounded({
  variable: "--font-unbounded",
  subsets: ["latin"],
  weight: "600",
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

/** Само за светещата табела на началната – тегли се, когато потрябва. */
const led = Sofia_Sans_Extra_Condensed({
  variable: "--font-led",
  subsets: ["latin", "cyrillic"],
  weight: "600",
  display: "swap",
  preload: false,
});

export async function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = await getDictionary(lang);
  return {
    metadataBase: new URL(process.env.URL ?? "https://busspotburgas.netlify.app"),
    title: { default: t.meta.title, template: "%s · busspotburgas" },
    description: t.meta.description,
    applicationName: "busspotburgas",
    openGraph: { siteName: "busspotburgas", type: "website", locale: lang === "bg" ? "bg_BG" : "en_GB", images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image" },
    appleWebApp: { capable: true, title: "busspot", statusBarStyle: "default" },
    alternates: { languages: { bg: "/bg", en: "/en" } },
    icons: { apple: "/icons/apple-touch-icon.png" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#131C26" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  const cosmetics = await getCosmetics();
  const navLabels = {
    home: t.nav.home,
    fleet: t.nav.fleet,
    upload: t.nav.upload,
    live: t.nav.liveShort,
    profile: t.nav.profile,
  };

  return (
    <html lang={lang} className={`${unbounded.variable} ${inter.variable} ${led.variable} antialiased`} suppressHydrationWarning>
      <head>
        {/* 1) Netlify вмъква HTML коментар (и нов ред) в <head>, което чупи хидратацията на React (грешка #418) –
               махаме коментарите и празните текстове от <head>, преди React да стигне дотук.
            2) Тъмен режим: избраното от човека, иначе както е телефонът – преди да се нарисува страницата.
            0) Пазим поканата на браузъра за инсталиране – идва веднъж и рано (lib/install.ts) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `var __errs=[];addEventListener("error",function(e){if(__errs&&__errs.length<5)__errs.push(e)});addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__bip=e;dispatchEvent(new Event("bip"))});try{for(var n=document.head.firstChild;n;){var x=n.nextSibling;if(n.nodeType===8||(n.nodeType===3&&!n.data.trim()))n.remove();n=x}}catch(e){}try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}try{var d=new Date();if((d.getMonth()===11||(d.getMonth()===0&&d.getDate()<=7))&&localStorage.getItem("xmas")!=="off")document.documentElement.classList.add("xmas");if((d.getMonth()===11&&d.getDate()===31)||(d.getMonth()===0&&d.getDate()<=3))document.documentElement.classList.add("ny")}catch(e){}`,
          }}
        />
      </head>
      <body className="flex min-h-dvh flex-col">
        <CosmeticsProvider map={cosmetics}>
        <ViewAsBar lang={lang} />
        <Header lang={lang} t={t} />
        <Suspense>
          <SiteNotices lang={lang} />
          <LiveIntro lang={lang} />
        </Suspense>
        <main className="flex-1">{children}</main>
        <Footer t={t} lang={lang} />
        <Suspense fallback={<BottomNavView lang={lang} labels={navLabels} pathname="" />}>
          <BottomNav lang={lang} labels={navLabels} />
        </Suspense>
        </CosmeticsProvider>
        <Snow />
        <RegisterSW />
        <Suspense fallback={null}>
          <AutoUpdate />
          <Usage />
        </Suspense>
        <ErrorReporter />
        <Presence />
        <Analytics />
      </body>
    </html>
  );
}
