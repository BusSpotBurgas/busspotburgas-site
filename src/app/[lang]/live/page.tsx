import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InstallGate } from "@/components/InstallGate";
import { SofiaMap } from "@/components/SofiaMap";
import { getDictionary, hasLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/live">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).nav.live };
}

/** Автобусите, трамваите и тролеите на София в момента. */
export default async function LivePage({ params }: PageProps<"/[lang]/live">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <>
      <h1 className="sr-only">{t.nav.live}</h1>
      <SofiaMap
        title={t.nav.live}
        loading={lang === "en" ? "Loading the map…" : "Зареждам картата…"}
        src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/sofia/razpisanie.json.gz`}
      />
      <InstallGate lang={lang} />
    </>
  );
}
