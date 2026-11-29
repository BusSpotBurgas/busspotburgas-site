import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Thread } from "@/components/Thread";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";
import { getThread } from "@/lib/threads";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Разговор на админа с един спотър. */
export default async function AdminThreadPage({ params }: PageProps<"/[lang]/admin/messages/[userId]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-2xl animate-pulse px-4 py-8" />}>
      <Inner params={params} />
    </Suspense>
  );
}

async function Inner({ params }: { params: PageProps<"/[lang]/admin/messages/[userId]">["params"] }) {
  const { lang, userId } = await params;
  if (!hasLocale(lang) || !/^[0-9a-f-]{36}$/i.test(userId)) notFound();
  const l = lang as Locale;
  const user = await requireUser(l, `/${l}/admin/messages/${userId}`);
  const t = await getDictionary(l);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const db = await createSessionClient();
  const [{ data: p }, messages] = await Promise.all([db.from("profiles").select("display_name").eq("id", userId).maybeSingle(), getThread(userId)]);
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
      <Link href={`/${l}/admin/messages`} className="text-sm font-semibold text-sea-600 hover:underline">← {t.threads.adminTitle}</Link>
      <h1 className="font-display text-2xl font-extrabold">
        💬 <Link href={`/${l}/spotter/${userId}`} className="hover:underline">{p.display_name ?? "—"}</Link>
      </h1>
      <Thread messages={messages} userId={userId} asAdmin lang={l} t={t.threads.ui} />
    </div>
  );
}
