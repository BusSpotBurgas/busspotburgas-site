import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NewPoll, PollAdminButtons, PollCard } from "@/components/Polls";
import { PollVoters } from "@/components/PollVoters";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { getPolls, getPollVoters } from "@/lib/polls";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminPollsPage({ params }: PageProps<"/[lang]/admin/polls">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Admin lang={lang} />
    </Suspense>
  );
}

async function Admin({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/polls`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const polls = await getPolls(user.id, false, 50);
  const voters = await getPollVoters(polls.map((p) => p.id));
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">📊 Анкети</h1>
      <NewPoll />
      <div className="space-y-4">
        {polls.map((p) => (
          <div key={p.id} className="space-y-1">
            <PollCard poll={p} lang={lang} canVote />
            <PollVoters options={p.options} voters={voters[p.id] ?? []} lang={lang} />
            <PollAdminButtons id={p.id} open={p.open} />
          </div>
        ))}
      </div>
    </div>
  );
}
