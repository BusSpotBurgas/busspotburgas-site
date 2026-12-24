import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PollCard } from "@/components/Polls";
import { getCurrentUser } from "@/lib/auth";
import { hasLocale, type Locale } from "@/lib/i18n";
import { getPolls } from "@/lib/polls";

export async function generateMetadata({ params }: PageProps<"/[lang]/polls">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "Polls" : "Анкети" };
}

export default async function PollsPage({ params }: PageProps<"/[lang]/polls">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{lang === "en" ? "Polls" : "Анкети"}</h1>
      <p className="text-muted">{lang === "en" ? "Vote and see what the other spotters think." : "Гласувай и виж какво мислят другите спотъри."}</p>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-card bg-surface" />}>
        <List lang={lang} />
      </Suspense>
    </div>
  );
}

async function List({ lang }: { lang: Locale }) {
  const user = await getCurrentUser();
  const polls = await getPolls(user?.id ?? null);
  if (!polls.length) return <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">{lang === "en" ? "No polls yet." : "Още няма анкети."}</p>;
  return (
    <div className="space-y-4">
      {polls.map((p) => (
        <PollCard key={p.id} poll={p} lang={lang} canVote={Boolean(user)} />
      ))}
    </div>
  );
}
