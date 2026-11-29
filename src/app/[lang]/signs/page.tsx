import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SignSimulator } from "@/components/SignSimulator";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { SIGN_CODES } from "@/lib/sign-codes";

export async function generateMetadata({ params }: PageProps<"/[lang]/signs">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).signs.title };
}

/** Симулатор на табелите и на пулта на шофьора. */
export default async function SignsPage({ params }: PageProps<"/[lang]/signs">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  // Истинските кодове от пултовете на Бургасбус
  const dests = SIGN_CODES;
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{t.signs.title}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t.signs.lead}</p>
      <div className="mt-6">
        <SignSimulator dests={dests} l={t.signs} />
      </div>
    </div>
  );
}
