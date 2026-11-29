import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { IdeaForm, StatusPill, type Idea } from "@/components/Ideas";
import { MembersOnly } from "@/components/MembersOnly";
import { getCurrentUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[lang]/ideas">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return { title: (await getDictionary(lang)).ideas.title };
}

/** Идеи за сайта – спотърът пише, админите получават известие. */
export default async function IdeasPage({ params }: PageProps<"/[lang]/ideas">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:py-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">💡 {t.ideas.title}</h1>
      <p className="text-muted">{t.ideas.lead}</p>
      <Suspense fallback={<div className="h-48 animate-pulse rounded-card bg-surface" />}>
        <MembersOnly lang={lang} t={t} next={`/${lang}/ideas`} show="card" cardTitle={t.ideas.guestTitle} cardLead={t.ideas.guestLead}>
          <Mine lang={lang} />
        </MembersOnly>
      </Suspense>
    </div>
  );
}

async function Mine({ lang }: { lang: Locale }) {
  const [t, user] = await Promise.all([getDictionary(lang), getCurrentUser()]);
  if (!user) return null;
  const db = await createSessionClient();
  const { data } = await db.from("ideas").select("id,text,status,admin_note,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
  const mine = (data ?? []) as Idea[];
  const i = t.ideas;
  return (
    <div className="space-y-5">
      <IdeaForm t={{ placeholder: i.placeholder, send: i.send, sent: i.sent, short: i.short, rateLimit: i.rateLimit, error: t.errors.generic }} />
      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold">{i.mine}</h2>
          <ul className="space-y-2">
            {mine.map((x) => (
              <li key={x.id} className="space-y-2 rounded-card border border-line bg-surface p-4 shadow-card">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <StatusPill s={x.status} t={i.status} />
                  <span>{new Date(x.created_at).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia" })}</span>
                </div>
                <p className="whitespace-pre-wrap break-words">{x.text}</p>
                {x.admin_note && (
                  <p className="rounded-lg bg-canvas p-3 text-sm">
                    <span className="font-semibold">{i.answer}:</span> {x.admin_note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
