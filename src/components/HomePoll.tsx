import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getPolls } from "@/lib/polls";
import { PollCard } from "./Polls";

/** Активната анкета на началната страница */
export async function HomePoll({ lang }: { lang: string }) {
  const user = await getCurrentUser();
  const [poll] = await getPolls(user?.id ?? null, true, 1);
  if (!poll) return null;
  return (
    <section className="mx-auto max-w-6xl px-5 pt-10 lg:px-4">
      <div className="mx-auto max-w-2xl">
        <PollCard poll={poll} lang={lang} canVote={Boolean(user)} />
        <Link href={`/${lang}/polls`} className="mt-2 inline-block text-sm font-semibold text-sea-600 hover:underline">
          {lang === "en" ? "All polls →" : "Всички анкети →"}
        </Link>
      </div>
    </section>
  );
}
