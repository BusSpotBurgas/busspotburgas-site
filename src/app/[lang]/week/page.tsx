import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PhotoCard } from "@/components/PhotoCard";
import { WeekVoteButton } from "@/components/Week";
import { getCurrentUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { PHOTO_COLS, type PhotoRow } from "@/lib/photo-shared";
import { createSessionClient } from "@/lib/supabase/server";
import { sofiaMidnight, weekStart } from "@/lib/week";

export async function generateMetadata({ params }: PageProps<"/[lang]/week">): Promise<Metadata> {
  const { lang } = await params;
  return { title: lang === "en" ? "Photo of the week" : "Снимка на седмицата" };
}

export default async function WeekPage({ params }: PageProps<"/[lang]/week">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-8" />}>
      <Week lang={lang} />
    </Suspense>
  );
}

async function Week({ lang }: { lang: Locale }) {
  const bg = lang !== "en";
  const [t, user] = await Promise.all([getDictionary(lang), getCurrentUser()]);
  const wk = weekStart();
  const end = new Date(`${wk}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 7);
  const db = await createSessionClient();
  const [photosQ, votesQ, winnersQ] = await Promise.all([
    db.from("photos").select(`${PHOTO_COLS},reviewed_at`).eq("status", "approved").gte("reviewed_at", sofiaMidnight(wk)).lt("reviewed_at", sofiaMidnight(end.toISOString().slice(0, 10))).order("reviewed_at", { ascending: false }).limit(200),
    db.from("potw_votes").select("user_id,photo_id").eq("week", wk),
    db.from("weekly_awards").select("week,photo_id,votes").order("week", { ascending: false }).limit(6),
  ]);
  const votes = (votesQ.data ?? []) as { user_id: string; photo_id: string }[];
  const count = (id: string) => votes.filter((v) => v.photo_id === id).length;
  const mineVote = user ? votes.find((v) => v.user_id === user.id)?.photo_id ?? null : null;
  const photos = ((photosQ.data ?? []) as unknown as (PhotoRow & { reviewed_at: string })[]).sort((a, b) => count(b.id) - count(a.id));
  const winners = (winnersQ.data ?? []) as { week: string; photo_id: string | null; votes: number }[];
  const { data: winPhotos } = winners.length
    ? await db.from("photos").select(PHOTO_COLS).in("id", winners.map((w) => w.photo_id).filter(Boolean) as string[])
    : { data: [] };
  const wp = new Map(((winPhotos ?? []) as unknown as PhotoRow[]).map((p) => [p.id, p]));
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(bg ? "bg-BG" : "en-GB", { day: "numeric", month: "short" });
  const last = winners[0];
  const lastPhoto = last?.photo_id ? wp.get(last.photo_id) : undefined;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <div className="rounded-card bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 p-6 text-white shadow-card">
        <h1 className="font-display text-3xl font-extrabold">🏅 {bg ? "Снимка на седмицата" : "Photo of the week"}</h1>
        <p className="mt-1 max-w-2xl text-white/90">
          {bg
            ? "Гласувай за най-хубавата снимка, одобрена тази седмица (пон–нед). Имаш 1 глас на седмица и можеш да го смениш. В понеделник победителят взима +20 точки."
            : "Vote for the best photo approved this week (Mon–Sun). One vote per week. The winner gets +20 points on Monday."}
        </p>
      </div>

      {lastPhoto && (
        <section className="grid items-center gap-4 rounded-card border border-amber-200 bg-amber-50/60 p-4 sm:grid-cols-[minmax(0,1fr)_1fr]">
          <PhotoCard p={lastPhoto} lang={lang} former={t.photo.formerSpotter} />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700">🏆 {bg ? "Победител миналата седмица" : "Last week's winner"}</p>
            <p className="font-display text-2xl font-extrabold">{lastPhoto.author_name}</p>
            <p className="text-sm text-muted">
              {bg ? "седмицата от" : "week of"} {fmt(last.week)} · {last.votes} {bg ? (last.votes === 1 ? "глас" : "гласа") : "votes"}
            </p>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 font-display text-xl font-bold">
          🗳 {bg ? "Тази седмица" : "This week"} <span className="text-sm font-normal text-muted">({bg ? "от" : "from"} {fmt(wk)})</span>
        </h2>
        {photos.length === 0 ? (
          <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">{bg ? "Още няма одобрени снимки тази седмица." : "No approved photos this week yet."}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((p) => (
              <li key={p.id} className="space-y-2">
                <PhotoCard p={p} lang={lang} former={t.photo.formerSpotter} />
                <div className="flex items-center justify-between gap-2">
                  {user && user.id !== p.user_id ? (
                    <WeekVoteButton key={`${mineVote === p.id}-${count(p.id)}`} photoId={p.id} voted={mineVote === p.id} votes={count(p.id)} lang={lang} />
                  ) : (
                    <span className="text-sm font-semibold text-muted">🏅 {count(p.id)} {bg ? (count(p.id) === 1 ? "глас" : "гласа") : "votes"}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {!user && (
          <p className="mt-3 text-sm">
            <Link href={`/${lang}/login?next=/${lang}/week`} className="font-semibold text-sea-600 hover:underline">
              {bg ? "Влез" : "Log in"}
            </Link>{" "}
            {bg ? "за да гласуваш." : "to vote."}
          </p>
        )}
      </section>

      {winners.length > 1 && (
        <section>
          <h2 className="mb-3 font-display text-xl font-bold">📚 {bg ? "Предишни победители" : "Past winners"}</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {winners.slice(1).map((w) => {
              const p = w.photo_id ? wp.get(w.photo_id) : undefined;
              return p ? (
                <div key={w.week}>
                  <PhotoCard p={p} lang={lang} former={t.photo.formerSpotter} />
                  <p className="mt-1 text-xs text-muted">
                    {fmt(w.week)} · {w.votes} {bg ? (w.votes === 1 ? "глас" : "гласа") : "votes"}
                  </p>
                </div>
              ) : null;
            })}
          </div>
        </section>
      )}
    </div>
  );
}
