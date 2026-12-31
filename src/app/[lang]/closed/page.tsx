import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BurgasScene } from "@/components/BurgasScene";
import { ClosedText, ClosedWatch } from "@/components/ClosedSite";
import { getFleet } from "@/lib/fleet";
import { hasLocale } from "@/lib/i18n";
import { createPublicClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: { absolute: "busspotburgas" } };

/** 🔒 Екранът, докато сайтът е затворен. Тук праща proxy.ts – адресът горе си остава този, който човекът е искал. */
export default async function ClosedPage({ params }: PageProps<"/[lang]/closed">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const fleet = await getFleet();
  return (
    <div className="site-closed">
      <BurgasScene models={fleet.models} className="h-[190px] shrink-0 bg-[var(--sc-sky)] sm:h-[260px]" />
      <div className="mx-auto w-full max-w-md px-6 py-10 text-center">
        <Suspense fallback={<div className="h-52" />}>
          <Text lang={lang} />
        </Suspense>
        <Link href={`/${lang}/login`} prefetch={false} className="mt-10 inline-block text-sm text-muted hover:text-ink hover:underline">
          {lang === "en" ? "Admin sign-in" : "Вход за админи"}
        </Link>
      </div>
    </div>
  );
}

async function Text({ lang }: { lang: string }) {
  await connection();
  const now = new Date().toISOString();
  const { data } = await createPublicClient().from("site_notices").select("title,body,ends_at").eq("kind", "closed").lte("starts_at", now).gt("ends_at", now).order("ends_at", { ascending: false }).limit(1);
  const n = data?.[0] as { title: string; body: string | null; ends_at: string } | undefined;
  // без пренасочване: входът помни отговора за малко и двете страници биха се препращали една към друга
  if (!n)
    return (
      <a href={`/${lang}`} className="grid min-h-12 place-items-center rounded-xl bg-sea-500 px-5 font-semibold text-white hover:bg-sea-600">
        {lang === "en" ? "The site is open. Go to the home page" : "Сайтът е отворен. Към началото"}
      </a>
    );
  return (
    <>
      <ClosedText n={n} lang={lang} />
      <ClosedWatch />
    </>
  );
}
