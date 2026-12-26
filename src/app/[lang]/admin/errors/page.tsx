import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ErrorsView, type ErrorRow } from "@/components/ErrorsView";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { sofiaDay } from "@/lib/photo-shared";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ErrorsPage({ params }: PageProps<"/[lang]/admin/errors">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Load lang={lang} />
    </Suspense>
  );
}

async function Load({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/errors`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  const db = await createSessionClient();
  const { data, error } = await db.from("site_errors").select("day,hash,kind,page,message,at,device,app,version,hits,last_at").order("last_at", { ascending: false }).limit(1000);
  if (error) console.error("site_errors:", error.message);
  return <ErrorsView lang={lang} title={t.admin.title} today={sofiaDay()} rows={(data ?? []) as ErrorRow[]} failed={Boolean(error)} />;
}
