import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminIdea, type Idea } from "@/components/Ideas";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminIdeasPage({ params }: PageProps<"/[lang]/admin/ideas">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <List lang={lang} />
    </Suspense>
  );
}

async function List({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/ideas`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const db = await createSessionClient();
  const { data } = await db.from("ideas").select("id,text,status,admin_note,created_at,profiles(display_name)").order("created_at", { ascending: false }).limit(300);
  const rows = ((data ?? []) as unknown as (Idea & { profiles: { display_name: string | null } | null })[]).map((r) => ({ ...r, author: r.profiles?.display_name ?? null }));
  // Новите първо, после останалите
  const ideas = [...rows.filter((r) => r.status === "new"), ...rows.filter((r) => r.status !== "new")];
  const i = t.ideas;
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">💡 {i.adminTitle}</h1>
      <p className="text-muted">{i.adminLead.replace("{n}", String(rows.filter((r) => r.status === "new").length))}</p>
      {ideas.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">{i.none}</p>
      ) : (
        <ul className="space-y-3">
          {ideas.map((x) => (
            <AdminIdea
              key={x.id}
              idea={x}
              lang={lang}
              t={{ status: i.status, note: i.note, save: i.save, saved: i.saved, del: i.del, confirmDel: i.confirmDel, error: t.errors.generic, anon: i.anon }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
