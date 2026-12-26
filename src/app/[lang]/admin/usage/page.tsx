import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UsageView, type Guest, type Row } from "@/components/UsageView";
import { allRows } from "@/lib/all-rows";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { sofiaDay } from "@/lib/photo-shared";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function UsagePage({ params }: PageProps<"/[lang]/admin/usage">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Load lang={lang} />
    </Suspense>
  );
}

async function Load({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/usage`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  const db = await createSessionClient();
  const today = sofiaDay();
  const from = new Date(Date.parse(today) - 29 * 864e5).toISOString().slice(0, 10);
  const [rows, guests] = await Promise.all([
    allRows<Row>((a, b) => db.from("app_usage").select("day,user_id,app,map_opens,map_at,last_at,profiles(display_name)").gte("day", from).order("day", { ascending: false }).order("user_id").order("app").range(a, b)),
    db.from("app_usage_guests").select("day,app,visits,maps").gte("day", from),
  ]);
  return <UsageView lang={lang} title={t.admin.title} today={today} rows={rows} guests={(guests.data ?? []) as Guest[]} failed={Boolean(guests.error)} />;
}
