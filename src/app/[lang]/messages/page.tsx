import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Thread } from "@/components/Thread";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { getThread } from "@/lib/threads";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Разговорът на спотъра с админа. */
export default async function MessagesPage({ params }: PageProps<"/[lang]/messages">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-2xl animate-pulse px-4 py-8" />}>
      <Inner lang={lang} />
    </Suspense>
  );
}

async function Inner({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/messages`);
  const [t, messages] = await Promise.all([getDictionary(lang), getThread(user.id)]);
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
      <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{t.threads.myTitle}</h1>
      <p className="text-muted">{t.threads.myLead}</p>
      <Thread messages={messages} userId={user.id} asAdmin={false} lang={lang} t={t.threads.ui} />
    </div>
  );
}
