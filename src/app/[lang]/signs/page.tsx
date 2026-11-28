import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SignSimulator } from "@/components/SignSimulator";
import { getDictionary, hasLocale } from "@/lib/i18n";
import { getSignDestinations } from "@/lib/lines";

export async function generateMetadata({ params }: PageProps<"/[lang]/signs">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).signs.title };
}

/** Симулатор на табелите и на пулта на шофьора. */
export default async function SignsPage({ params }: PageProps<"/[lang]/signs">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const [t, lineDests] = await Promise.all([getDictionary(lang), getSignDestinations()]);
  // Специални надписи без номер на линия (кодът им е условен, докато не знаем истинския от пулта)
  const dests = [...lineDests, { code: 999, line: "", kind: "bus" as const, front: "ЗА ГАРАЖ", side: "ЗА ГАРАЖ" }];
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
