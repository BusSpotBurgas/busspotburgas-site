import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OwnLines } from "@/components/OwnLines";
import { getCurrentUser } from "@/lib/auth";
import { hasLocale } from "@/lib/i18n";
import type { OwnLine } from "@/lib/own-lines-actions";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[lang]/lines/own">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "Invent your own line" : "Измисли своя линия" };
}

/** Измисли линия: спирки, номер, цвят и автобус; другите гласуват дали биха се возили. */
export default async function OwnLinesPage({ params }: PageProps<"/[lang]/lines/own">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const bg = lang === "bg";
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <Link href={`/${lang}/lines/map`} className="text-sm font-semibold text-sea-600 hover:underline">← {bg ? "Карта на линиите" : "Lines map"}</Link>
      <h1 className="mt-2 font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{bg ? "Измисли своя линия" : "Invent your own line"}</h1>
      <p className="mt-2 max-w-2xl text-muted">{bg ? "Избери спирки, дай ѝ номер и реши кой автобус ще я кара. Другите казват дали биха се возили." : "Pick stops, give it a number and choose the bus. Others say if they would ride it."}</p>
      <Suspense fallback={<div className="mt-5 h-96 animate-pulse rounded-card bg-line" />}>
        <Own lang={lang} />
      </Suspense>
    </div>
  );
}

async function Own({ lang }: { lang: string }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const { data, error } = await (await createSessionClient()).rpc("own_lines_list");
  if (error) console.error("own_lines_list", error.message);
  // без списък остава само чертаенето, публикуването се скрива
  return <OwnLines lang={lang} saved={error ? null : ((data ?? []) as OwnLine[])} admin={user.profile.role === "admin"} />;
}
